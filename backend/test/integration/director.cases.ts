import { expect, it } from '@jest/globals';
import * as bcrypt from 'bcryptjs';
import { CicloEscolar, Rol, Usuario, UsuarioPlantel } from '../../src/entities';
import { ContextoIntegracion } from './contexto';

export function registrarDirector(ctx: ContextoIntegracion) {
  it('director consulta todo su plantel sin poder modificarlo', async () => {
    const usuarios = ctx.dataSource.getRepository(Usuario), roles = ctx.dataSource.getRepository(Rol);
    const rol = await roles.findOneBy({ clave: 'DIRECTOR' }) ?? await roles.save(roles.create({ clave: 'DIRECTOR', nombre: 'Director' }));
    const email = `director_consulta_${ctx.sufijo}@example.invalid`;
    const cuenta = await usuarios.save(usuarios.create({
      email, passwordHash: await bcrypt.hash('Integracion_Segura_42!', 4),
      nombre: 'Dirección', apellidoPaterno: 'Consulta', activo: true, roles: [rol],
    }));
    await ctx.dataSource.getRepository(UsuarioPlantel).save({ usuarioId: cuenta.id, plantelId: ctx.plantelId, activo: true });
    const token = await ctx.emitirToken(email);

    const [ciclo] = await ctx.dataSource.getRepository(CicloEscolar).find({ take: 1 });
    const lecturas = [
      '/alumnos', `/alumnos/${ctx.alumnoId}`, `/alumnos/${ctx.alumnoId}/historial`, '/docentes', '/academico/grupos',
      '/academico/materias', '/academico/bitacora', `/calificaciones/alumno/${ctx.alumnoId}`, `/planteles/${ctx.plantelId}`,
      '/reportes/resumen', '/finanzas/cargos', '/finanzas/pagos', '/finanzas/adeudos', '/finanzas/conceptos',
      `/finanzas/alumnos/${ctx.alumnoId}/estado-cuenta`, '/finanzas/bitacora', `/analitica?cicloId=${ciclo.id}`, '/seguimiento/pendientes', '/seguimiento/tramites', '/seguimiento/calidad', '/seguimiento/movimientos',
      '/cartera', '/programas-especiales', '/recursamientos', '/conducta/incidencias', '/academico/catalogos/carreras', '/usuarios/listado?tipo=PERSONAL',
    ];
    const estados = await Promise.all(lecturas.map(async (ruta) => [ruta, (await ctx.api(ruta, { token })).response.status]));
    expect(estados.filter(([, estado]) => estado !== 200)).toEqual([]);

    const vedadas: [string, string][] = [
      ['GET', `/planteles/${ctx.otroPlantelId}`], ['GET', `/alumnos?plantelId=${ctx.otroPlantelId}`],
      ['GET', '/configuracion/bbva'], ['GET', '/usuarios'], ['PATCH', `/alumnos/${ctx.alumnoId}`], ['DELETE', `/alumnos/${ctx.alumnoId}`],
      ['POST', '/docentes'], ['POST', '/academico/grupos'], ['POST', '/calificaciones/captura'], ['POST', '/finanzas/pagos'],
      ['POST', `/finanzas/cargos/${ctx.cargoWebhookId}/cancelacion`], ['POST', '/calendario'], ['PUT', `/planteles/${ctx.plantelId}/director`],
    ];
    const rechazos = await Promise.all(vedadas.map(async ([method, ruta]) => {
      const { response } = await ctx.api(ruta, { method, token, ...(method === 'GET' ? {} : { body: {} }) });
      return [method, ruta, response.status];
    }));
    expect(rechazos.filter(([, , estado]) => estado !== 403)).toEqual([]);
    expect((await ctx.api('/auth/me', { token })).data.roles.map((r: Rol) => r.clave)).toEqual(['DIRECTOR']);
  });
}
