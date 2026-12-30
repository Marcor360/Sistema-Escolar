import { expect, it } from '@jest/globals';
import * as bcrypt from 'bcryptjs';
import { In } from 'typeorm';
import {
  Alumno, CicloEscolar, Docente, Grupo, GrupoMateria, HorarioClase, Inscripcion, Materia, Rol, Usuario, UsuarioPlantel,
} from '../../src/entities';
import { ContextoIntegracion } from './contexto';

export function registrarHorarios(ctx: ContextoIntegracion) {
  it('horarios: rechaza choques de grupo, docente y salón, respeta el plantel y muestra solo lo propio', async () => {
    const ds = ctx.dataSource, anio = new Date().getFullYear();
    const ciclo = await ds.getRepository(CicloEscolar).save({
      clave: 'HR' + ctx.sufijo, nombre: 'Ciclo horarios', fechaInicio: `${anio}-01-01`, fechaFin: `${anio}-12-31`, activo: true, estado: 'ACTIVO',
    });
    const passwordHash = await bcrypt.hash('Integracion_Segura_42!', 4);
    const roles = ds.getRepository(Rol);
    if (!await roles.findOneBy({ clave: 'DIRECTOR' })) await roles.save({ clave: 'DIRECTOR', nombre: 'Director' });
    const cuenta = async (clave: string, rol: string, plantelId: number) => {
      const email = `hr_${clave}_${ctx.sufijo}@example.invalid`;
      ctx.passwords.set(email, 'Integracion_Segura_42!');
      const usuario = await ds.getRepository(Usuario).save({
        email, nombre: 'Horario', apellidoPaterno: clave, passwordHash, activo: true,
        roles: await roles.findBy({ clave: In([rol]) }),
      });
      if (rol !== 'ALUMNO') await ds.getRepository(UsuarioPlantel).save({ usuarioId: usuario.id, plantelId, activo: true });
      return usuario;
    };
    const docente = async (clave: string) => {
      const usuario = await cuenta(clave, 'MAESTRO', ctx.plantelId);
      const expediente = await ds.getRepository(Docente).save({ usuarioId: usuario.id, numEmpleado: `H${clave}${ctx.sufijo}`.slice(0, 20), estatus: 'ACTIVO' });
      return { id: expediente.id, email: usuario.email };
    };
    const [ana, luis] = [await docente('A'), await docente('B')];
    const grupo = (nombre: string) => ds.getRepository(Grupo).save({ plantelId: ctx.plantelId, cicloId: ciclo.id, nombre: `${nombre} ${ctx.sufijo}`, activo: true });
    const materia = (n: number) => ds.getRepository(Materia).save({ clave: `HR${n}${ctx.sufijo}`, nombre: `Materia horario ${n}`, creditos: 0, activo: true });
    const [g1, g2, m1, m2] = [await grupo('H1'), await grupo('H2'), await materia(1), await materia(2)];
    const clase = (grupoId: number, materiaId: number, docenteId: number | null) => ds.getRepository(GrupoMateria).save({ grupoId, materiaId, docenteId });
    const c1 = await clase(g1.id, m1.id, ana.id), c2 = await clase(g1.id, m2.id, luis.id);
    const c3 = await clase(g2.id, m1.id, ana.id), c4 = await clase(g2.id, m2.id, null);

    const emailDe = async (id: number) => (await ds.getRepository(Usuario).findOneByOrFail({ id })).email;
    const admin = await ctx.emitirToken(await emailDe(ctx.adminId));
    const adminB = await ctx.emitirToken((await cuenta('adminB', 'ADMINISTRATIVO', ctx.otroPlantelId)).email);
    const maestro = await ctx.emitirToken(ana.email);
    const enviar = (ruta: string, body: unknown, token = admin, method = 'POST') => ctx.api(ruta, { method, token, body });

    const salonNuevo = { plantelId: ctx.plantelId, nombre: 'Aula H ' + ctx.sufijo, capacidad: 30 };
    const salon = await enviar('/horarios/salones', salonNuevo);
    expect(salon.response.status).toBe(201);
    expect((await enviar('/horarios/salones', salonNuevo)).response.status).toBe(409);
    expect((await enviar('/horarios/salones', { ...salonNuevo, nombre: 'Ajeno' }, adminB)).response.status).toBe(403);
    expect((await enviar('/horarios/salones', { ...salonNuevo, nombre: 'Maestro' }, maestro)).response.status).toBe(403);

    const base = { grupoMateriaId: c1.id, diaSemana: 1, inicio: '07:00', fin: '08:30', salonId: salon.data.id };
    // Dos solicitudes simultáneas del mismo espacio: solo una se guarda.
    const simultaneas = await Promise.all([enviar('/horarios', base), enviar('/horarios', base)]);
    expect(simultaneas.map((r) => r.response.status).sort()).toEqual([201, 409]);
    const creada = simultaneas.find((r) => r.response.status === 201)!.data;
    expect(creada).toMatchObject({ inicio: '07:00', fin: '08:30', materia: 'Materia horario 1', salon: salonNuevo.nombre });

    const choque = async (datos: object, recurso: string) => {
      const r = await enviar('/horarios', { ...base, salonId: null, ...datos });
      expect(r.response.status).toBe(409);
      expect(r.data.message).toContain(recurso);
    };
    await choque({ grupoMateriaId: c2.id, inicio: '08:00', fin: '09:00' }, 'el grupo');
    await choque({ grupoMateriaId: c3.id, inicio: '06:30', fin: '07:30' }, 'el docente');
    await choque({ grupoMateriaId: c4.id, salonId: salon.data.id }, 'el salón');
    expect((await enviar('/horarios', { ...base, inicio: '09:00', fin: '09:00' })).response.status).toBe(400);
    expect((await enviar('/horarios', { ...base, inicio: '7:00' })).response.status).toBe(400);
    expect((await enviar('/horarios', { ...base, diaSemana: 2 }, adminB)).response.status).toBe(403);

    // Una clase puede empezar cuando termina la anterior, y otra sin docente puede coincidir en otro espacio.
    expect((await enviar('/horarios', { ...base, grupoMateriaId: c2.id, inicio: '08:30', fin: '10:00' })).response.status).toBe(201);
    const libre = await enviar('/horarios', { ...base, grupoMateriaId: c4.id, salonId: null });
    expect(libre.response.status).toBe(201);
    // Asignar después a un docente ocupado también se rechaza.
    expect((await enviar(`/academico/grupo-materias/${c4.id}/docente/${ana.id}`, undefined, admin, 'PATCH')).response.status).toBe(409);
    expect((await enviar(`/academico/grupo-materias/${c4.id}/docente/${luis.id}`, undefined, admin, 'PATCH')).response.status).toBe(200);

    // Editar la propia sesión no choca consigo misma.
    const editada = await enviar(`/horarios/${creada.id}`, { ...base, fin: '08:15' }, admin, 'PUT');
    expect(editada.response.status).toBe(200);
    expect(editada.data.fin).toBe('08:15');
    expect((await enviar(`/horarios/${creada.id}`, { ...base, grupoMateriaId: c2.id }, admin, 'PUT')).response.status).toBe(404);
    expect((await enviar(`/horarios/salones/${salon.data.id}`, { activo: false }, admin, 'PATCH')).response.status).toBe(409);

    const alumnoUsuario = await cuenta('alumno', 'ALUMNO', ctx.plantelId);
    const alumno = await ds.getRepository(Alumno).save({ usuarioId: alumnoUsuario.id, plantelId: ctx.plantelId, matricula: 'HR' + ctx.sufijo, estatus: 'ACTIVO' });
    const token = await ctx.emitirToken(alumnoUsuario.email);
    expect((await ctx.api('/horarios/mio', { token })).data).toEqual([]);
    await ds.getRepository(Inscripcion).save({ alumnoId: alumno.id, grupoId: g1.id, estatus: 'ACTIVA' });
    const propio = await ctx.api('/horarios/mio', { token });
    expect(propio.data.map((s: { grupoMateriaId: number }) => Number(s.grupoMateriaId))).toEqual([c1.id, c2.id]);
    expect((await ctx.api('/horarios/mio', { token: maestro })).data).toHaveLength(1);
    expect((await ctx.api(`/horarios?grupoId=${g1.id}`, { token })).response.status).toBe(403);
    expect((await ctx.api(`/horarios?grupoId=${g1.id}`, { token: admin })).data).toHaveLength(2);
    expect((await ctx.api(`/horarios?grupoId=${g1.id}`, { token: adminB })).response.status).toBe(403);

    // Dirección consulta su plantel sin modificarlo.
    const director = await ctx.emitirToken((await cuenta('director', 'DIRECTOR', ctx.plantelId)).email);
    const directorB = await ctx.emitirToken((await cuenta('directorB', 'DIRECTOR', ctx.otroPlantelId)).email);
    expect((await ctx.api(`/horarios?grupoId=${g1.id}`, { token: director })).data).toHaveLength(2);
    expect((await ctx.api(`/horarios?grupoId=${g1.id}`, { token: directorB })).response.status).toBe(403);
    expect((await enviar('/horarios', { ...base, diaSemana: 3 }, director)).response.status).toBe(403);
    expect((await enviar(`/horarios/${libre.data.id}`, undefined, adminB, 'DELETE')).response.status).toBe(403);
    expect((await enviar(`/horarios/${libre.data.id}`, undefined, admin, 'DELETE')).response.status).toBe(200);
    // Un ciclo cerrado conserva su horario sin cambios.
    // El cierre gana aunque la baja ya haya pasado su primera validación.
    let baja!: ReturnType<typeof enviar>;
    await ds.transaction(async (manager) => {
      const ciclos = manager.getRepository(CicloEscolar);
      await ciclos.findOne({ where: { id: ciclo.id }, lock: { mode: 'pessimistic_write' } });
      baja = enviar(`/horarios/${creada.id}`, undefined, admin, 'DELETE');
      await new Promise((resolver) => setTimeout(resolver, 500));
      await ciclos.update(ciclo.id, { estado: 'CERRADO', activo: false });
    });
    expect((await baja).response.status).toBe(409);
    expect((await enviar(`/horarios/${creada.id}`, undefined, admin, 'DELETE')).response.status).toBe(409);
    expect((await ctx.api('/horarios/mio', { token })).data).toEqual([]);
    expect(await ds.getRepository(HorarioClase).countBy({ grupoMateria: { grupoId: g1.id } })).toBe(2);
  });
}
