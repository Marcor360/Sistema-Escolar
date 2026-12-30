import { existsSync } from 'fs';
import { basename, resolve } from 'path';
import * as bcrypt from 'bcryptjs';
import { beforeAll, describe, expect, it } from '@jest/globals';
import {
  Alumno, CicloEscolar, Docente, Entrega, Grupo, GrupoMateria, Inscripcion, Materia, Material,
  ParticipacionAsignatura, Rol, TemaAdjunto, Usuario,
} from '../../src/entities';
import { ContextoIntegracion } from './contexto';

const CLAVE = 'Integracion_Tareas_42!';
const HORA = 3_600_000;
/** Los archivos subidos llevan UUID; los registros ficticios de otros casos, no. */
const ARCHIVO_SUBIDO = /^\/uploads\/[0-9a-f-]{36}\.\w+$/;

/** De la publicación a la nota: lo que ve cada quien y cómo queda ligado en la base y en `uploads/`. */
export function registrarRecorridoTareas(ctx: ContextoIntegracion) {
  describe('Recorrido de tareas entre docente y alumnos', () => {
    let maestro: string;
    let clase: GrupoMateria;
    let otraClase: GrupoMateria;
    let alumnos: { id: number; token: string }[];
    const repo = <T extends object>(entidad: new () => T) => ctx.dataSource.getRepository(entidad);

    async function crearUsuario(clave: string, rol: string) {
      const email = `rt_${clave}_${ctx.sufijo}@example.invalid`;
      ctx.passwords.set(email, CLAVE);
      return repo(Usuario).save({
        email, nombre: 'Recorrido', apellidoPaterno: clave, activo: true, activacionPendiente: false,
        passwordHash: await bcrypt.hash(CLAVE, 4), roles: [await repo(Rol).findOneByOrFail({ clave: rol })],
      });
    }
    const publicar = async (titulo: string, extras: object = {}, grupoMateriaId = clase.id): Promise<number> => {
      const r = await ctx.api('/actividades', { method: 'POST', token: maestro, body: { grupoMateriaId, titulo, ...extras } });
      expect(r.response.status).toBe(201);
      return r.data.id;
    };
    const entregar = (id: number, token: string, contenido = 'Mi trabajo') => {
      const form = new FormData();
      form.append('archivo', new Blob([contenido]), 'trabajo.txt');
      return ctx.api(`/actividades/${id}/entrega`, { method: 'POST', token, body: form });
    };
    const listado = async (token: string) => (await ctx.api('/alumnos/me/tareas/listado?porPagina=100', { token })).data;

    beforeAll(async () => {
      const sello = `RT${ctx.sufijo}`;
      const ciclo = await repo(CicloEscolar).save({
        clave: sello, nombre: 'Ciclo tareas', fechaInicio: '2026-01-01', fechaFin: '2026-12-31', estado: 'ACTIVO', activo: true,
      });
      const [grupo, otroGrupo] = await repo(Grupo).save(['A', 'B'].map((letra) => (
        { plantelId: ctx.plantelId, cicloId: ciclo.id, nombre: `Tareas ${letra} ${ctx.sufijo}`, activo: true })));
      const materia = await repo(Materia).save({ clave: sello, nombre: 'Materia tareas', creditos: 0, activo: true });
      const cuenta = await crearUsuario('docente', 'MAESTRO');
      const docente = await repo(Docente).save({ usuarioId: cuenta.id, numEmpleado: sello, estatus: 'ACTIVO' });
      [clase, otraClase] = await repo(GrupoMateria).save([grupo, otroGrupo].map((g) => (
        { grupoId: g.id, materiaId: materia.id, docenteId: docente.id })));
      maestro = await ctx.emitirToken(cuenta.email);
      alumnos = [];
      for (const [i, grupoId] of [grupo.id, grupo.id, otroGrupo.id].entries()) {
        const usuario = await crearUsuario(`alumno${i}`, 'ALUMNO');
        const alumno = await repo(Alumno).save({
          usuarioId: usuario.id, plantelId: ctx.plantelId, matricula: `RT${i}${ctx.sufijo}`, estatus: 'ACTIVO',
        });
        await repo(Inscripcion).save({ alumnoId: alumno.id, grupoId, estatus: 'ACTIVA' });
        alumnos.push({ id: alumno.id, token: await ctx.emitirToken(usuario.email) });
      }
    });

    it('el alumno lee las instrucciones, abre su archivo y recibe la nota', async () => {
      const [ana, beto] = alumnos;
      const id = await publicar('Ensayo', { descripcion: 'Escribe dos cuartillas' });
      const antes = await ctx.api(`/alumnos/me/tareas/${id}`, { token: ana.token });
      expect(antes.data).toMatchObject({ descripcion: 'Escribe dos cuartillas', entrega: null });

      const enviada = await entregar(id, ana.token, 'Ensayo de Ana');
      expect(enviada.response.status).toBe(201);
      const fila = await repo(Entrega).findOneByOrFail({ actividadId: id, alumnoId: ana.id });
      expect(existsSync(resolve(process.env.UPLOADS_DIR!, basename(fila.archivoRuta!)))).toBe(true);

      const detalle = (await ctx.api(`/alumnos/me/tareas/${id}`, { token: ana.token })).data;
      expect(detalle.entrega).toMatchObject({ id: fila.id, archivoNombre: 'trabajo.txt', estatus: 'ENTREGADA' });
      expect(detalle.entrega.fechaEntregado).toBeTruthy();
      expect(JSON.stringify(detalle)).not.toContain('/uploads/');
      const enlace = await ctx.api(`/archivos/entregas/${fila.id}/enlace`, { token: ana.token });
      expect(await (await fetch(new URL(enlace.data.url, ctx.baseUrl))).text()).toBe('Ensayo de Ana');
      expect((await ctx.api(`/archivos/entregas/${fila.id}/enlace`, { token: beto.token })).response.status).toBe(403);

      const nota = await ctx.api(`/entregas/${fila.id}/calificar`, {
        method: 'PATCH', token: maestro, body: { calificacion: 9, escalaMaxima: 10, comentario: 'Bien' },
      });
      expect(nota.response.status).toBe(200);
      const final = (await ctx.api(`/alumnos/me/tareas/${id}`, { token: ana.token })).data.entrega;
      expect(final).toMatchObject({ estatus: 'CALIFICADA', calificacion: 9, comentarioDocente: 'Bien' });
    });

    it('lista primero lo pendiente por fecha y al final lo entregado', async () => {
      const beto = alumnos[1];
      const entregada = await publicar('Orden entregada', { fechaEntrega: new Date(Date.now() + HORA).toISOString() });
      const sinFecha = await publicar('Orden sin fecha');
      const lejana = await publicar('Orden lejana', { fechaEntrega: new Date(Date.now() + 9 * HORA).toISOString() });
      const proxima = await publicar('Orden próxima', { fechaEntrega: new Date(Date.now() + 2 * HORA).toISOString() });
      expect((await entregar(entregada, beto.token)).response.status).toBe(201);
      const ids = (await listado(beto.token)).datos.map((t: { id: number }) => t.id);
      const propias = [proxima, lejana, sinFecha, entregada];
      expect(ids.filter((id: number) => propias.includes(id))).toEqual(propias);
      expect(ids.at(-1)).toBe(entregada);
    });

    it('el docente ve quién falta por entregar', async () => {
      const [ana, beto, recursante] = alumnos;
      const id = await publicar('Faltantes');
      const participacion = await repo(ParticipacionAsignatura).save({
        idempotencia: `rt-${ctx.sufijo}`, alumnoId: recursante.id, grupoMateriaId: clase.id, cupoTotalConfirmado: 30, intento: 1,
        inscripcionPrincipalId: (await repo(Inscripcion).findOneByOrFail({ alumnoId: recursante.id })).id, estado: 'ACTIVA',
        activoClave: `${clase.id}:${recursante.id}`,
      });
      await entregar(id, ana.token);
      const faltan = await ctx.api(`/actividades/${id}/sin-entrega`, { token: maestro });
      expect(faltan.response.status).toBe(200);
      expect(faltan.data.total).toBe(2);
      expect(faltan.data.datos.map((a: { id: number }) => a.id)).toEqual([beto.id, recursante.id]);
      expect(Object.keys(faltan.data.datos[0]).sort()).toEqual(['apellidoPaterno', 'id', 'matricula', 'nombre']);
      expect((await ctx.api(`/actividades/${id}/sin-entrega`, { token: beto.token })).response.status).toBe(403);

      // El contador de Inicio cuenta exactamente lo que la lista muestra como pendiente, con recursamientos.
      const { datos } = await listado(recursante.token);
      expect(datos.map((t: { id: number }) => t.id)).toContain(id);
      const { data } = await ctx.api('/seguimiento/pendientes', { token: recursante.token });
      const tarjeta = data.find((t: { titulo: string }) => t.titulo === 'Actividades sin entrega');
      expect(tarjeta.cantidad).toBe(datos.filter((t: { entrega: unknown }) => !t.entrega).length);
      await repo(ParticipacionAsignatura).delete(participacion.id);
    });

    it('el temario admite el cuarto parcial solo en clases de cuatro parciales', async () => {
      const tema = (indice: number) => ctx.api('/temarios', {
        method: 'POST', token: maestro, body: { grupoMateriaId: clase.id, indice, titulo: 'Cierre', contenido: 'Repaso', parcial: 4 },
      });
      expect((await tema(1)).response.status).toBe(201);
      await repo(GrupoMateria).update(clase.id, { regimenEvaluacion: 'LEGADO_100' });
      expect((await tema(2)).response.status).toBe(400);
      await repo(GrupoMateria).update(clase.id, { regimenEvaluacion: 'CUATRO_PARCIALES_10' });
    });

    it('una entrega no espera a quien esté usando los datos del docente', async () => {
      const id = await publicar('Sin espera', {}, otraClase.id);
      const runner = ctx.dataSource.createQueryRunner();
      await runner.connect();
      await runner.startTransaction();
      try {
        await runner.manager.getRepository(Docente).findOneOrFail({
          where: { id: otraClase.docenteId! }, lock: { mode: 'pessimistic_write' }, loadEagerRelations: false,
        });
        const estado = await Promise.race([
          entregar(id, alumnos[2].token).then((r) => r.response.status),
          new Promise((listo) => setTimeout(() => listo('en espera'), 5_000)),
        ]);
        expect(estado).toBe(201);
      } finally {
        await runner.rollbackTransaction();
        await runner.release();
      }
    });

    it('acepta envíos simultáneos a actividades recién publicadas', async () => {
      for (let ronda = 0; ronda < 5; ronda++) {
        const ids = await Promise.all([0, 1, 2, 3].map((n) => publicar(`Ráfaga ${ronda}-${n}`)));
        const envios = await Promise.all(ids.flatMap((id) => alumnos.slice(0, 2).map((a) => entregar(id, a.token))));
        expect(envios.map((e) => e.response.status)).toEqual(Array(8).fill(201));
      }
    });
  });
}

/** Al final de la suite: ningún registro apunta a un archivo ausente. */
export function registrarArchivosLigados(ctx: ContextoIntegracion) {
  it('cada archivo registrado durante la suite existe en uploads', async () => {
    const rutas = (await Promise.all([
      ctx.dataSource.getRepository(Entrega).find({ loadEagerRelations: false }),
      ctx.dataSource.getRepository(Material).find(),
      ctx.dataSource.getRepository(TemaAdjunto).findBy({ activo: true }),
    ])).flat().map((f) => f.archivoRuta).filter((r): r is string => !!r && ARCHIVO_SUBIDO.test(r));
    expect(rutas.length).toBeGreaterThan(0);
    expect(rutas.filter((r) => !existsSync(resolve(process.env.UPLOADS_DIR!, basename(r))))).toEqual([]);
  });
}
