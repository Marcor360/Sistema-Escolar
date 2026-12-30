import { expect, it } from '@jest/globals';
import * as bcrypt from 'bcryptjs';
import { In } from 'typeorm';
import { Alumno, Calificacion, CicloEscolar, DocumentoEmitido, Grupo, GrupoMateria, Inscripcion, Materia, PeriodoCalificacion, Rol, Usuario, UsuarioPlantel } from '../../src/entities';
import { ContextoIntegracion } from './contexto';

export function registrarDocumentos(ctx: ContextoIntegracion) {
  it('documentos: emite con datos fijos, verifica sin sesión, respeta plantel y titular, y refleja la cancelación', async () => {
    const ds = ctx.dataSource, anio = new Date().getFullYear();
    const ciclo = await ds.getRepository(CicloEscolar).save({
      clave: 'DQ' + ctx.sufijo, nombre: 'Ciclo documentos', fechaInicio: `${anio}-01-01`, fechaFin: `${anio}-12-31`, activo: true, estado: 'ACTIVO',
    });
    const passwordHash = await bcrypt.hash('Integracion_Segura_42!', 4);
    const roles = ds.getRepository(Rol);
    if (!await roles.findOneBy({ clave: 'DIRECTOR' })) await roles.save({ clave: 'DIRECTOR', nombre: 'Director' });
    const cuenta = async (clave: string, rol: string, plantelId: number) => {
      const email = `dq_${clave}_${ctx.sufijo}@example.invalid`;
      ctx.passwords.set(email, 'Integracion_Segura_42!');
      const usuario = await ds.getRepository(Usuario).save({
        email, nombre: 'Documento', apellidoPaterno: clave, passwordHash, activo: true, roles: await roles.findBy({ clave: In([rol]) }),
      });
      if (rol !== 'ALUMNO') await ds.getRepository(UsuarioPlantel).save({ usuarioId: usuario.id, plantelId, activo: true });
      return usuario;
    };
    const titular = await cuenta('titular', 'ALUMNO', ctx.plantelId), ajeno = await cuenta('ajeno', 'ALUMNO', ctx.plantelId);
    const alumno = await ds.getRepository(Alumno).save({ usuarioId: titular.id, plantelId: ctx.plantelId, matricula: 'DQ' + ctx.sufijo, estatus: 'ACTIVO' });
    await ds.getRepository(Alumno).save({ usuarioId: ajeno.id, plantelId: ctx.plantelId, matricula: 'DZ' + ctx.sufijo, estatus: 'ACTIVO' });
    const admin = await ctx.emitirToken((await ds.getRepository(Usuario).findOneByOrFail({ id: ctx.adminId })).email!);
    const adminB = await ctx.emitirToken((await cuenta('adminB', 'ADMINISTRATIVO', ctx.otroPlantelId)).email!);
    const propio = await ctx.emitirToken(titular.email!), otro = await ctx.emitirToken(ajeno.email!);
    const emitir = (tipo: string, token = admin) => ctx.api('/documentos', { method: 'POST', token, body: { alumnoId: alumno.id, tipo } });

    expect((await emitir('CONSTANCIA')).response.status).toBe(409);
    const grupo = await ds.getRepository(Grupo).save({ plantelId: ctx.plantelId, cicloId: ciclo.id, nombre: 'DQ ' + ctx.sufijo, activo: true });
    const materia = await ds.getRepository(Materia).save({ clave: 'DQ' + ctx.sufijo, nombre: 'Materia documento', creditos: 6, activo: true });
    const clase = await ds.getRepository(GrupoMateria).save({ grupoId: grupo.id, materiaId: materia.id, regimenEvaluacion: 'CUATRO_PARCIALES_10' });
    await ds.getRepository(Inscripcion).save({ alumnoId: alumno.id, grupoId: grupo.id, estatus: 'ACTIVA' });
    await ds.getRepository(Calificacion).save({ alumnoId: alumno.id, grupoMateriaId: clase.id, parcial: 0, calificacion: 9, escalaMaxima: 10 });
    // Una Final sin cierre todavía no es definitiva.
    expect((await emitir('KARDEX')).response.status).toBe(409);
    await ds.getRepository(PeriodoCalificacion).save({ grupoMateriaId: clase.id, parcial: 0, estatus: 'CERRADO' });

    expect((await emitir('CONSTANCIA', adminB)).response.status).toBe(403);
    expect((await emitir('CONSTANCIA', propio)).response.status).toBe(403);
    const constancia = await emitir('CONSTANCIA'), kardex = await emitir('KARDEX');
    expect([constancia.response.status, kardex.response.status]).toEqual([201, 201]);
    expect(constancia.data.folio).toMatch(/^CE-\d{6}$/);
    expect(JSON.stringify(constancia.data)).not.toContain('codigo');

    const codigoDe = async (id: number) => (await ds.getRepository(DocumentoEmitido).findOneByOrFail({ id })).codigo;
    const verificado = await ctx.api(`/documentos/verificar/${await codigoDe(kardex.data.id)}`);
    expect(verificado.response.status).toBe(200);
    expect(verificado.data).toMatchObject({ folio: kardex.data.folio, materias: 1, promedio: 9, canceladoEn: null });
    expect(JSON.stringify(verificado.data)).not.toContain(alumno.matricula);
    expect((await ctx.api(`/documentos/verificar/${'0'.repeat(32)}`)).response.status).toBe(404);

    // Corregir la nota después no altera el documento emitido.
    await ds.getRepository(Calificacion).update({ alumnoId: alumno.id }, { calificacion: 6 });
    expect((await ctx.api(`/documentos/verificar/${await codigoDe(kardex.data.id)}`)).data.promedio).toBe(9);

    expect((await ctx.api(`/documentos?alumnoId=${alumno.id}`, { token: admin })).data).toHaveLength(2);
    expect((await ctx.api(`/documentos?alumnoId=${alumno.id}`, { token: adminB })).response.status).toBe(403);
    // Dirección consulta y descarga en su plantel, sin emitir.
    const director = await ctx.emitirToken((await cuenta('director', 'DIRECTOR', ctx.plantelId)).email!);
    expect((await ctx.api(`/documentos?alumnoId=${alumno.id}`, { token: director })).data).toHaveLength(2);
    expect((await ctx.api(`/documentos/${kardex.data.id}/pdf`, { token: director })).response.status).toBe(200);
    expect((await emitir('CONSTANCIA', director)).response.status).toBe(403);
    expect((await ctx.api('/documentos/mios', { token: propio })).data).toHaveLength(2);
    expect((await ctx.api('/documentos/mios', { token: otro })).data).toEqual([]);
    expect((await ctx.api(`/documentos/${constancia.data.id}/pdf`, { token: adminB })).response.status).toBe(403);
    expect((await ctx.api(`/documentos/${constancia.data.id}/enlace`, { token: otro })).response.status).toBe(404);
    const enlace = await ctx.api(`/documentos/${constancia.data.id}/enlace`, { token: propio });
    const ruta = String(enlace.data.url).replace(/^\/api/, '');
    const descarga = await ctx.api(ruta);
    expect(descarga.response.status).toBe(200);
    expect(descarga.response.headers.get('content-type')).toContain('application/pdf');
    expect((await ctx.api(ruta.replace(`/${constancia.data.id}/`, `/${kardex.data.id}/`))).response.status).toBe(403);

    // Un traslado no permite que el plantel nuevo lea las calificaciones del anterior.
    await ds.getRepository(Alumno).update(alumno.id, { plantelId: ctx.otroPlantelId });
    expect((await emitir('KARDEX', adminB)).response.status).toBe(403);
    await ds.getRepository(DocumentoEmitido).update(kardex.data.id, { plantelId: ctx.otroPlantelId });
    expect((await ctx.api(`/documentos/${kardex.data.id}/pdf`, { token: adminB })).response.status).toBe(403);

    const cancelar = (token: string) => ctx.api(`/documentos/${constancia.data.id}/cancelar`, { method: 'POST', token, body: { motivo: 'Datos por corregir' } });
    expect((await cancelar(adminB)).response.status).toBe(403);
    expect((await cancelar(admin)).response.status).toBe(201);
    expect((await cancelar(admin)).response.status).toBe(409);
    expect((await ctx.api(ruta)).response.status).toBe(409);
    expect((await ctx.api(`/documentos/verificar/${await codigoDe(constancia.data.id)}`)).data.canceladoEn).not.toBeNull();
  });
}
