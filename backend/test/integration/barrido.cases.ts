import { curpFicticia } from './identidad-ficticia';
import { crearInscripcionFixture } from './fixtures-inscripcion';
import { EventoCalendario, BibliotecaCarpeta } from '../../src/entities';
import { extraerStreamsPdf } from './pdf-streams';
import { ArchivoLimpieza, Inscripcion } from '../../src/entities';
import { ContextoIntegracion } from './contexto';
import { expect,it } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { compararPassword } from '../../src/common/password-bcrypt';
import { AuthService } from '../../src/auth/auth.service';
import { UsuariosService } from '../../src/usuarios/usuarios.service';
import { Usuario, OrdenPago, Alumno, GrupoMateria, Materia, Grupo } from '../../src/entities';
export function registrarBarrido(ctx: ContextoIntegracion) {
  it('calendario paginado conserva alcance y revisión; selector de carpetas no expone otro plantel', async()=>{
    const token = async(id:number)=>ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({id})).email);
    const root=await token(ctx.superadminId),admin=await token(ctx.adminId),alumno=await token(ctx.alumnoUsuarioId),finanzas=await token(ctx.finanzasId);
    const prefijo=`EV${ctx.sufijo}`, repo=ctx.dataSource.getRepository(EventoCalendario);
    const eventos=await repo.save(Array.from({length:115},(_,i)=>({titulo:`${prefijo} ${i}`,fechaInicio:new Date('2060-01-05T10:00:00Z'),tipo:'GENERAL' as const,plantelId:ctx.plantelId,creadoPorId:ctx.adminId})));
    const ajeno=await repo.save({titulo:prefijo+' ajeno',fechaInicio:new Date('2060-01-05T10:00:00Z'),tipo:'GENERAL',plantelId:ctx.otroPlantelId,creadoPorId:ctx.superadminId});
    const ruta=`/calendario/listado?desde=2060-01-01&hasta=2060-01-31&buscar=${prefijo}`;
    const primera=await ctx.api(ruta,{token:admin}),ultima=await ctx.api(ruta+'&pagina=12',{token:admin});
    expect(primera.response.status).toBe(200);expect(primera.data).toMatchObject({total:115,pagina:1,porPagina:10});expect(primera.data.datos).toHaveLength(10);expect(ultima.data.datos).toHaveLength(5);
    expect(primera.data.datos.map((r:{id:number})=>r.id)).toEqual(eventos.slice(0,10).map(e=>e.id));
    expect((await ctx.api(ruta,{token:root})).data.total).toBe(116);
    expect((await ctx.api(ruta+'&plantelId='+ctx.otroPlantelId,{token:admin})).response.status).toBe(403);
    for(const q of ['pagina=0','porPagina=101','desde=incorrecta']) expect((await ctx.api('/calendario/listado?'+q,{token:admin})).response.status).toBe(400);
    expect((await ctx.api('/calendario/'+ajeno.id,{token:admin})).response.status).toBe(403);
    expect((await ctx.api('/calendario/'+eventos[0].id,{token:alumno})).response.status).toBe(403);
    const detalle=await ctx.api('/calendario/'+eventos[0].id,{token:admin});expect(detalle.data.revision).toHaveLength(64);
    expect((await ctx.api('/calendario/'+eventos[0].id,{method:'PATCH',token:admin,body:{titulo:prefijo+' corregido',revision:detalle.data.revision}})).response.status).toBe(200);
    expect((await ctx.api('/calendario/'+eventos[0].id,{method:'PATCH',token:admin,body:{titulo:'Perder cambio',revision:detalle.data.revision}})).response.status).toBe(409);
    const literal=await repo.save({titulo:prefijo+' %_! literal',fechaInicio:new Date('2060-01-05T10:00:00Z'),tipo:'GENERAL',plantelId:ctx.plantelId,creadoPorId:ctx.adminId});
    expect((await ctx.api('/calendario/listado?desde=2060-01-01&hasta=2060-01-31&buscar='+encodeURIComponent('%_!'),{token:admin})).data.datos.map((r:{id:number})=>r.id)).toEqual([literal.id]);
    const antigua=await ctx.api('/calendario?desde=2060-01-01&hasta=2060-01-31',{token:admin});expect(Array.isArray(antigua.data)).toBe(true);expect(antigua.data.some((e:{id:number})=>e.id===ajeno.id)).toBe(false);
    const carpeta=await ctx.dataSource.getRepository(BibliotecaCarpeta).save({plantelId:ctx.plantelId,nombre:prefijo,padreId:null});
    const carpetas=await ctx.api('/biblioteca/carpetas?plantelId='+ctx.plantelId,{token:admin});expect(carpetas.response.status).toBe(200);expect(carpetas.data.some((c:{id:number})=>c.id===carpeta.id)).toBe(true);
    expect((await ctx.api('/biblioteca/carpetas?plantelId='+ctx.otroPlantelId,{token:admin})).response.status).toBe(403);
    expect((await ctx.api('/biblioteca/carpetas?plantelId='+ctx.plantelId,{token:finanzas})).response.status).toBe(403);
  });
  it('solo SUPERADMIN desactiva materias y conserva referencias históricas', async () => {
    const tokenDe = async (id: number) => ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id })).email);
    const root = await tokenDe(ctx.superadminId), admin = await tokenDe(ctx.adminId);
    const finanzas = await tokenDe(ctx.finanzasId), alumno = await tokenDe(ctx.alumnoUsuarioId);
    const creada = await ctx.api('/academico/materias', { method: 'POST', token: admin,
      body: { clave: `PM${ctx.sufijo}`, nombre: 'Materia de permisos', creditos: 0 } });
    expect(creada.response.status).toBe(201);
    const id = creada.data.id, ruta = `/academico/materias/${id}`;
    expect((await ctx.api(ruta, { method: 'PATCH', token: admin, body: { nombre: 'Materia editada' } })).response.status).toBe(200);
    expect((await ctx.api(ruta, { method: 'PATCH', token: admin, body: { activo: false } })).response.status).toBe(400);
    expect((await ctx.api(ruta, { method: 'DELETE' })).response.status).toBe(401);
    for (const token of [admin, finanzas, alumno]) {
      expect((await ctx.api(ruta, { method: 'DELETE', token })).response.status).toBe(403);
    }
    expect((await ctx.dataSource.getRepository(Materia).findOneByOrFail({ id })).activo).toBe(true);
    const clase = await ctx.dataSource.getRepository(GrupoMateria).findOneByOrFail({ id: ctx.grupoMateriaIdMaestro });
    const grupo = await ctx.dataSource.getRepository(Grupo).save({ cicloId: clase.grupo.cicloId,
      plantelId: ctx.plantelId, nombre: `PM${ctx.sufijo}`, activo: false });
    const historica = await ctx.dataSource.getRepository(GrupoMateria).save({ regimenEvaluacion: 'LEGADO_100', grupoId: grupo.id, materiaId: id, docenteId: null });
    expect((await ctx.api(ruta, { method: 'DELETE', token: root })).response.status).toBe(200);
    expect(await ctx.dataSource.getRepository(Materia).findOneByOrFail({ id })).toMatchObject({ activo: false, nombre: 'Materia editada' });
    expect(await ctx.dataSource.getRepository(GrupoMateria).findOneByOrFail({ id: historica.id })).toMatchObject({ materiaId: id });
    const catalogo = await ctx.api('/academico/materias', { token: admin });
    expect(catalogo.data.some((m: { id: number }) => m.id === id)).toBe(false);
  });

  it('resoluciones de conciliación: paginación validada y acceso exclusivo financiero', async () => {
    const token = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.finanzasId })).email);
    const alumno = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.alumnoUsuarioId })).email);
    const ruta = '/finanzas/conciliacion/resoluciones';
    expect((await ctx.api(ruta)).response.status).toBe(401);
    expect((await ctx.api(ruta, { token: alumno })).response.status).toBe(403);
    const { response, data } = await ctx.api(ruta, { token });
    expect(response.status).toBe(200);
    expect(data).toMatchObject({ pagina: 1, porPagina: 10, total: expect.any(Number), datos: expect.any(Array) });
    expect(data.datos.length).toBeLessThanOrEqual(10);
    expect((await ctx.api(`${ruta}?porPagina=101`, { token })).response.status).toBe(400);
    const segunda = await ctx.api(`${ruta}?pagina=2&porPagina=1`, { token });
    expect(segunda.response.status).toBe(200);
    expect(segunda.data).toMatchObject({ pagina: 2, porPagina: 1 });
    expect(segunda.data.datos.length).toBeLessThanOrEqual(1);
  });

  it('edición de marca y carga concurrente preservan el logo; la sustitución conserva su limpieza',async () => {
    const root = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.superadminId })).email);
    const { data: original } = await ctx.api('/configuracion/marca');
    const body = { nombreInstitucion: 'Marca Concurrente',nombreCorto: original.nombreCorto,colorPrimario: original.colorPrimario,colorAcento: original.colorAcento };
    const subir = () => {
      const form = new FormData();
      form.append('logo',new Blob([Buffer.from('UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoBAAEAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=','base64')],{ type: 'image/webp' }),'logo.webp');
      return ctx.api('/configuracion/marca/logo',{ method: 'POST',token: root,body: form });
    };
    try {
      const [edicion,carga] = await Promise.all([ctx.api('/configuracion/marca',{ method: 'PUT',token: root,body }),subir()]);
      expect(edicion.response.status).toBe(200); expect(carga.response.status).toBe(201);
      expect((await ctx.api('/configuracion/marca')).data).toMatchObject({ nombreInstitucion: body.nombreInstitucion,logoUrl: carga.data.logoUrl });
      const origin = ctx.baseUrl.replace(/\/api$/, '');
      const publico = await fetch(`${origin}${carga.data.logoUrl}`);
      expect(publico.headers.get('cache-control')).toContain('immutable');
      expect(publico.status).toBe(200); expect(publico.headers.get('content-type')).toMatch(/image\/webp/);
      expect(Buffer.from(await publico.arrayBuffer()).subarray(0, 4).toString()).toBe('RIFF');
      expect(carga.data.logoUrl).toMatch(/^\/uploads\/marca-logo-[0-9a-f-]+\.webp$/);
      const falsa = new FormData(); falsa.append('logo', new Blob(['contenido falso'], { type: 'image/webp' }), 'falso.webp');
      expect((await ctx.api('/configuracion/marca/logo', { method: 'POST', token: root, body: falsa })).response.status).toBe(400);
      const grande = new FormData(); grande.append('logo', new Blob([Buffer.alloc(10 * 1024 * 1024 + 1)], { type: 'image/webp' }), 'grande.webp');
      expect((await ctx.api('/configuracion/marca/logo', { method: 'POST', token: root, body: grande })).response.status).toBe(413);
      const admin = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.adminId })).email);
      const ajeno = new FormData(); ajeno.append('logo', new Blob(['no permitido']), 'ajeno.png');
      expect((await ctx.api('/configuracion/marca/logo', { method: 'POST', token: admin, body: ajeno })).response.status).toBe(403);
      expect((await ctx.api('/configuracion/marca')).data.logoUrl).toBe(carga.data.logoUrl);
      expect((await fetch(`${origin}/uploads/documento-privado.pdf`)).status).not.toBe(200);
      const reemplazo = await subir(); expect(reemplazo.response.status).toBe(201); expect(reemplazo.data.logoUrl).not.toBe(carga.data.logoUrl);
      expect(await ctx.dataSource.getRepository(ArchivoLimpieza).existsBy({ nombre: carga.data.logoUrl.slice('/uploads/'.length) })).toBe(true);
      expect((await ctx.api('/configuracion/marca')).data.logoUrl).toBe(reemplazo.data.logoUrl);
      expect((await ctx.api('/configuracion/marca/logo',{ method: 'DELETE',token: root })).response.status).toBe(200);
      expect(await ctx.dataSource.getRepository(ArchivoLimpieza).existsBy({ nombre: reemplazo.data.logoUrl.slice('/uploads/'.length) })).toBe(true);
    } finally {
      await ctx.api('/configuracion/marca/logo',{ method: 'DELETE',token: root });
      await ctx.api('/configuracion/marca',{ method: 'PUT',token: root,body: { ...body,nombreInstitucion: original.nombreInstitucion } });
    }
  });

  it('la boleta usa la misma identidad institucional configurable que web y móvil',async () => {
    const root = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.superadminId })).email);
    const { data: original } = await ctx.api('/configuracion/marca');
    const nombreInstitucion = 'Colegio Institucional General';
    try {
      expect((await ctx.api('/configuracion/marca',{ method: 'PUT',token: root,body: { nombreInstitucion,nombreCorto: original.nombreCorto,colorPrimario: original.colorPrimario,colorAcento: original.colorAcento } })).response.status).toBe(200);
      expect((await ctx.api('/configuracion/marca')).data.nombreInstitucion).toBe(nombreInstitucion);
      const clase = await ctx.dataSource.getRepository(GrupoMateria).findOneByOrFail({ id: ctx.grupoMateriaIdMaestro });
      const inscripcion = await ctx.dataSource.getRepository(Inscripcion).findOneByOrFail({ alumnoId: ctx.alumnoId,grupoId: clase.grupoId });
      const response = await fetch(`${ctx.baseUrl}/reportes/boleta/${ctx.alumnoId}?cicloId=${clase.grupo.cicloId}&inscripcionId=${inscripcion.id}`,{ headers: { authorization: `Bearer ${root}` } }); expect(response.status).toBe(200);
      const documento = Buffer.from(await response.arrayBuffer());
      const textos = extraerStreamsPdf(documento).flatMap((stream) => {
        const contenido = stream.toString('latin1');
        return [...contenido.matchAll(/<([0-9a-f]+)>/gi)].map((h) => Buffer.from(h[1],'hex').toString('latin1'));
      }).join('');
      expect(textos).toContain(nombreInstitucion);
    } finally { await ctx.api('/configuracion/marca',{ method: 'PUT',token: root,body: { nombreInstitucion: original.nombreInstitucion,nombreCorto: original.nombreCorto,colorPrimario: original.colorPrimario,colorAcento: original.colorAcento } }); }
  });

  it('contratos rechazan null, fechas con hora y valores que exceden las columnas antes de escribir',async () => {
    const root = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.superadminId })).email);
    const clase = await ctx.dataSource.getRepository(GrupoMateria).findOneByOrFail({ id: ctx.grupoMateriaIdMaestro });
    const pruebas: [string,string,unknown][] = [
      ['PATCH',`/academico/materias/${clase.materiaId}`,{ nombre: null }],
      ['PATCH',`/academico/materias/${clase.materiaId}`,{ creditos: null }],
      ['POST','/academico/ciclos',{ clave: `GDATE${ctx.sufijo}`,nombre: 'Civil',fechaInicio: '2027-01-01T00:00:00Z',fechaFin: '2027-12-31' }],
      ['POST','/finanzas/conceptos',{ clave: 'X'.repeat(21),nombre: 'Largo',tipo: 'OTRO',montoBase: 10 }],
      ['POST','/finanzas/conceptos',{ clave: `GP${ctx.sufijo}`,nombre: 'Precisión',tipo: 'OTRO',montoBase: 1.234 }],
    ];
    for (const [method,ruta,body] of pruebas) expect((await ctx.api(ruta,{ method,token: root,body })).response.status).toBe(400);
  });
  it('PATCH vacío, materia inexistente y claves duplicadas tienen errores de dominio, sin error 500',async () => {
    const root = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.superadminId })).email);
    const clase = await ctx.dataSource.getRepository(GrupoMateria).findOneByOrFail({ id: ctx.grupoMateriaIdMaestro });
    for (const ruta of [`/academico/materias/${clase.materiaId}`,`/academico/grupos/${clase.grupoId}`,`/academico/ciclos/${clase.grupo.cicloId}`]) expect((await ctx.api(ruta,{ method: 'PATCH',token: root,body: {} })).response.status).toBe(400);
    expect((await ctx.api('/academico/materias/2147483647',{ method: 'PATCH',token: root,body: { nombre: 'Inexistente' } })).response.status).toBe(404);
    expect((await ctx.api('/academico/materias',{ method: 'POST',token: root,body: { clave: clase.materia.clave,nombre: 'Duplicada' } })).response.status).toBe(409);
    const concepto = await ctx.api('/finanzas/conceptos',{ method: 'POST',token: root,body: { clave: `GCO${ctx.sufijo}`,nombre: 'General',tipo: 'OTRO',montoBase: 10 } }); expect(concepto.response.status).toBe(201);
    expect((await ctx.api('/finanzas/conceptos',{ method: 'POST',token: root,body: { clave: `GCO${ctx.sufijo}`,nombre: 'General',tipo: 'OTRO',montoBase: 10 } })).response.status).toBe(409);
    expect((await ctx.api(`/finanzas/conceptos/${concepto.data.id}`,{ method: 'PATCH',token: root,body: {} })).response.status).toBe(400);
  });
  it('difusión rechaza destinatarios inválidos y mensajes que exceden el almacenamiento',async () => {
    const root = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.superadminId })).email);
    for (const body of [{ titulo: 'Prueba',mensaje: 'Texto',usuarioIds: ['no-es-id'] },{ titulo: 'X'.repeat(151),mensaje: 'Texto',rol: 'ALUMNO' },{ titulo: 'Prueba',mensaje: 'X'.repeat(601),rol: 'ALUMNO' }]) expect((await ctx.api('/notificaciones/difundir',{ method: 'POST',token: root,body })).response.status).toBe(400);
  });

  it('el filtro de plantel de conducta se respeta para docentes con clases en dos planteles',async () => {
    const root = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.superadminId })).email);
    const post = (ruta: string,body: unknown,token = root) => ctx.api(ruta,{ method: 'POST',token,body });
    const docente = await post('/docentes',{ email: `barridocon_${ctx.sufijo}@example.invalid`,nombre: 'Docente',apellidoPaterno: 'Dos planteles',cedulaPendiente: true, numEmpleado: `BCON${ctx.sufijo}`,password: 'Integracion_Segura_42!',plantelIds: [ctx.plantelId,ctx.otroPlantelId] }); expect(docente.response.status).toBe(201);
    const clase = await ctx.dataSource.getRepository(GrupoMateria).findOneByOrFail({ id: ctx.grupoMateriaIdMaestro });
    const maestro = await ctx.emitirToken(`barridocon_${ctx.sufijo}@example.invalid`), ids: number[] = [];
    for (const [pos,plantelId] of [ctx.plantelId,ctx.otroPlantelId].entries()) {
      const alumno = await post('/alumnos',{ email: `barridoconal${pos}_${ctx.sufijo}@example.invalid`,nombre: 'Alumno',apellidoPaterno: 'Conducta',matricula: `BC${pos}${ctx.sufijo}`,curp: curpFicticia(),plantelId }); expect(alumno.response.status).toBe(201);
      const grupo = await post('/academico/grupos',{ nombre: `Conducta${pos}-${ctx.sufijo}`,cicloId: clase.grupo.cicloId,plantelId }); expect(grupo.response.status).toBe(201);
      expect((await post(`/academico/grupos/${grupo.data.id}/materias`,{ materiaId: clase.materiaId,docenteId: docente.data.id })).response.status).toBe(201);
      await crearInscripcionFixture(ctx,grupo.data.id,alumno.data.id);
      const incidencia = await post('/conducta/incidencias',{ alumnoId: alumno.data.id,grupoId: grupo.data.id,tipo: 'CONVIVENCIA',gravedad: 'LEVE',descripcion: 'Seguimiento interno de barrido',fecha: new Date().toISOString() },maestro); expect(incidencia.response.status).toBe(201); ids.push(incidencia.data.id);
    }
    const a = await ctx.api(`/conducta/incidencias?plantelId=${ctx.plantelId}`,{ token: maestro }); expect(a.response.status).toBe(200); expect(a.data.datos.map((i: { id: number }) => i.id)).toEqual([ids[0]]);
    const b = await ctx.api(`/conducta/incidencias?plantelId=${ctx.otroPlantelId}`,{ token: maestro }); expect(b.data.datos.map((i: { id: number }) => i.id)).toEqual([ids[1]]);
  });

  it('adeudos y órdenes de conciliación paginan sin errores y mantienen alcance',async () => {
    const root = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.superadminId })).email);
    const alumno = await ctx.dataSource.getRepository(Alumno).findOneByOrFail({ id: ctx.alumnoId });
    const orden = await ctx.dataSource.getRepository(OrdenPago).save({ alumnoId: alumno.id,plantelId: ctx.plantelId,monto: 10,descripcion: 'Incidencia de barrido',estatus: 'CREADA' });
    for (const ruta of ['/finanzas/adeudos?porPagina=1','/finanzas/conciliacion/ordenes']) {
      const r = await ctx.api(ruta,{ token: root }); expect(r.response.status).toBe(200); expect(r.data).toHaveProperty('datos'); expect(r.data.total).toBeGreaterThan(0);
    }
    const ordenes = await ctx.api('/finanzas/conciliacion/ordenes',{ token: root }); expect(ordenes.data.datos).toEqual(expect.arrayContaining([expect.objectContaining({ id: orden.id })]));
    const otro = await ctx.emitirFinanzasB();
    const restringidas = await ctx.api('/finanzas/conciliacion/ordenes',{ token: otro }); expect(restringidas.response.status).toBe(200); expect(restringidas.data.datos.some((o: { id: number }) => o.id === orden.id)).toBe(false);
  });
  it('cambios simultáneos de contraseña solo aceptan una vez la contraseña anterior',async () => {
    const root = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.superadminId })).email);
    const alta = await ctx.api('/usuarios',{ method: 'POST',token: root,body: { email: `barridoauth_${ctx.sufijo}@example.invalid`,nombre: 'Carrera',apellidoPaterno: 'Sesión',password: 'Integracion_Segura_42!',roles: ['FINANZAS'],plantelIds: [ctx.plantelId] } }); expect(alta.response.status).toBe(201);
    const auth = ctx.app.get(AuthService);
    const tokenAnterior = await ctx.emitirToken(alta.data.email);
    const actual = ctx.passwords.get(alta.data.email)!;
    const version = (await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: alta.data.id })).sessionVersion;
    const nuevas = ['Nueva_Carrera_Uno_42!', 'Nueva_Carrera_Dos_42!'];
    const resultados = await Promise.allSettled(nuevas.map(nueva => auth.cambiarPassword(alta.data.id, actual, nueva)));
    const ganador = resultados.findIndex(r => r.status === 'fulfilled');
    expect(resultados.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(resultados).toEqual(expect.arrayContaining([expect.objectContaining({ status: 'rejected', reason: expect.any(UnauthorizedException) })]));
    const usuario = await ctx.dataSource.getRepository(Usuario).findOneOrFail({ where: { id: alta.data.id }, select: { id: true, passwordHash: true, sessionVersion: true } });
    expect(usuario.sessionVersion).toBe(version + 1);
    expect(await compararPassword(nuevas[ganador], usuario.passwordHash)).toBe(true);
    expect(await compararPassword(actual, usuario.passwordHash)).toBe(false);
    expect((await ctx.api('/auth/me', { token: tokenAnterior })).response.status).toBe(401);
  });
  it('editar contraseña mientras se da de baja no reactiva el usuario',async () => {
    const root = await ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.superadminId })).email);
    const alta = await ctx.api('/usuarios',{ method: 'POST',token: root,body: { email: `barridobaja_${ctx.sufijo}@example.invalid`,nombre: 'Carrera',apellidoPaterno: 'Baja',password: 'Integracion_Segura_42!',roles: ['FINANZAS'],plantelIds: [ctx.plantelId] } }); expect(alta.response.status).toBe(201);
    const usuarios = ctx.app.get(UsuariosService);
    await Promise.all([usuarios.actualizar(alta.data.id,{ password: 'Nueva_Carrera_42!',nombre: 'Corregido' }),usuarios.desactivar(alta.data.id)]);
    expect((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: alta.data.id })).activo).toBe(false);
  });
}
