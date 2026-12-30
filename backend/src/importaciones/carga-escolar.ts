import { BadRequestException, ConflictException } from '@nestjs/common';
import { In } from 'typeorm';
import { CrearCarreraDto, CrearNivelDto, CrearPeriodoDto } from '../catalogos-academicos/catalogos.dto';
import { prepararPeriodo } from '../catalogos-academicos/materias-del-periodo';
import { exigirMateriaDePlan } from '../catalogos-academicos/publicacion-iua.service';
import { exigirMateriaPeriodoIua } from '../catalogos-academicos/regla-iua';
import {
  BitacoraAcademica, CarreraPlan, CicloEscolar, DistribucionPlan, Docente, Grupo, GrupoMateria, Materia,
  NivelAcademico, PeriodoAcademico, Plantel, UsuarioPlantel,
} from '../entities';
import {
  CargaLote, claveDe, ContextoCarga, controlDuplicados, enTandas, evaluarFilas, exigir, exigirAlcance, ids, porId, RegistroDuplicado, textos, validarDto,
} from './carga-comun';

const REGLA = 'Los duplicados se omiten sin modificar datos. Corrige todos los errores antes de confirmar: el archivo se guarda completo o no se guarda.';

function auditar(ctx: ContextoCarga, tipo: string, registros: { id: number; plantelId: number }[]) {
  const fecha = new Date();
  return enTandas(registros, (tanda) => ctx.manager.getRepository(BitacoraAcademica).insert(tanda.map(({ id, plantelId }) => ({
    usuarioId: ctx.user.sub, plantelId, accion: `IMPORTAR_${tipo}`, entidadId: id, detalle: 'Alta desde archivo validado y confirmado', fecha,
  }))));
}

function exigirPlantel(ctx: ContextoCarga, planteles: Map<number, Plantel>, plantelId: number) {
  exigirAlcance(ctx.permitidos, plantelId);
  if (!planteles.get(plantelId)?.activo) throw new ConflictException('Plantel inexistente o inactivo');
}

export const cargaNiveles: CargaLote<CrearNivelDto> = {
  rol: 'ADMINISTRATIVO', regla: REGLA,
  columnas: ['plantelId', 'clave', 'nombre'],
  async evaluar(ctx) {
    const plantelIds = ids(ctx.filas, 'plantelId');
    const planteles = await porId(ctx, Plantel, plantelIds);
    const previos = await ctx.manager.getRepository(NivelAcademico).findBy({ plantelId: In(plantelIds) });
    const registrar = controlDuplicados(previos.map((n) => claveDe(n.plantelId, n.clave)));
    return evaluarFilas(ctx.filas, this.columnas, async (fila) => {
      const nivel = await validarDto(CrearNivelDto, fila);
      exigirPlantel(ctx, planteles, nivel.plantelId);
      registrar(claveDe(nivel.plantelId, nivel.clave));
      return nivel;
    });
  },
  async guardar(ctx, validas) {
    const repo = ctx.manager.getRepository(NivelAcademico);
    await auditar(ctx, 'NIVELES', await repo.save(repo.create(validas), { chunk: 50 }));
  },
};

export const cargaCarreras: CargaLote<CrearCarreraDto> = {
  rol: 'ADMINISTRATIVO', regla: REGLA,
  columnas: ['plantelId', 'nivelId', 'clave', 'nombre', 'versionPlan'],
  async evaluar(ctx) {
    const plantelIds = ids(ctx.filas, 'plantelId');
    const planteles = await porId(ctx, Plantel, plantelIds);
    const niveles = await porId(ctx, NivelAcademico, ids(ctx.filas, 'nivelId'));
    const previas = await ctx.manager.getRepository(CarreraPlan).findBy({ plantelId: In(plantelIds) });
    const unica = (c: Pick<CarreraPlan, 'plantelId' | 'nivelId' | 'clave' | 'versionPlan'>) => claveDe(c.plantelId, c.nivelId, c.clave, c.versionPlan);
    const registrar = controlDuplicados(previas.map(unica));
    return evaluarFilas(ctx.filas, this.columnas, async (fila) => {
      const carrera = await validarDto(CrearCarreraDto, fila);
      exigirPlantel(ctx, planteles, carrera.plantelId);
      const nivel = niveles.get(carrera.nivelId);
      if (!nivel?.activo || nivel.plantelId !== carrera.plantelId) throw new ConflictException('El nivel no está activo en este plantel');
      registrar(unica(carrera));
      return carrera;
    });
  },
  async guardar(ctx, validas) {
    const repo = ctx.manager.getRepository(CarreraPlan);
    await auditar(ctx, 'CARRERAS', await repo.save(repo.create(validas), { chunk: 50 }));
  },
};

export const cargaPeriodos: CargaLote<CrearPeriodoDto> = {
  rol: 'ADMINISTRATIVO', regla: REGLA,
  columnas: ['plantelId', 'carreraId', 'cicloId', 'clave', 'nombre', 'tipo', 'numero', 'fechaInicio', 'fechaFin'],
  async evaluar(ctx) {
    const carreraIds = ids(ctx.filas, 'carreraId');
    const ciclos = await porId(ctx, CicloEscolar, ids(ctx.filas, 'cicloId'));
    const planteles = await porId(ctx, Plantel, ids(ctx.filas, 'plantelId'));
    const carreras = await porId(ctx, CarreraPlan, carreraIds);
    const niveles = await porId(ctx, NivelAcademico, [...new Set([...carreras.values()].map((c) => c.nivelId))].sort((a, b) => a - b));
    const planes = new Map((await ctx.manager.getRepository(DistribucionPlan).findBy({ carreraId: In(carreraIds) })).map((p) => [p.carreraId, p]));
    const previos = await ctx.manager.getRepository(PeriodoAcademico).findBy({ carreraId: In(carreraIds) });
    const unicas = (p: Pick<PeriodoAcademico, 'carreraId' | 'cicloId' | 'clave' | 'tipo' | 'numero'>) =>
      [claveDe(p.carreraId, p.cicloId, p.clave), claveDe(p.carreraId, p.cicloId, p.tipo, p.numero)];
    const registrar = controlDuplicados(previos.flatMap(unicas));
    return evaluarFilas(ctx.filas, this.columnas, async (fila) => {
      const periodo = await validarDto(CrearPeriodoDto, fila);
      exigirPlantel(ctx, planteles, periodo.plantelId);
      const carrera = carreras.get(periodo.carreraId), ciclo = ciclos.get(periodo.cicloId);
      if (!carrera?.activo || carrera.plantelId !== periodo.plantelId || !niveles.get(carrera.nivelId)?.activo) throw new ConflictException('La carrera no está activa en este plantel');
      if (!ciclo || !['ACTIVO', 'PREPARACION'].includes(ciclo.estado)) throw new ConflictException('El ciclo debe estar activo o en preparación');
      const { fechaInicio: inicio, fechaFin: fin } = periodo;
      if ((inicio || fin) && (!inicio || !fin || inicio > fin || inicio < ciclo.fechaInicio || fin > ciclo.fechaFin)) {
        throw new ConflictException(`Indica inicio y fin dentro del ciclo: ${ciclo.fechaInicio} a ${ciclo.fechaFin}`);
      }
      const plan = planes.get(periodo.carreraId);
      if (plan && (plan.periodicidad !== periodo.tipo || periodo.numero > plan.duracion)) {
        throw new ConflictException(`El plan de estudios es ${plan.periodicidad} con ${plan.duracion} periodos`);
      }
      registrar(...unicas(periodo));
      return periodo;
    });
  },
  async guardar(ctx, validas) {
    const repo = ctx.manager.getRepository(PeriodoAcademico);
    const periodos = await repo.save(repo.create(validas), { chunk: 50 });
    for (const periodo of periodos) await prepararPeriodo(ctx.manager, periodo);
    await auditar(ctx, 'PERIODOS', periodos);
  },
};

interface Asignacion { id: number | null; plantelId: number; grupoId: number; materiaId: number; docenteId: number | null }

/** Asigna materias a grupos y completa el docente de las que aún no lo tienen; nunca lo reemplaza. */
export const cargaAsignaciones: CargaLote<Asignacion> = {
  rol: 'ADMINISTRATIVO',
  regla: 'Asigna materias nuevas y completa el docente donde falta. Nunca reemplaza a un docente ya asignado. Corrige todos los errores antes de confirmar.',
  columnas: ['grupoId', 'materiaClave', 'numEmpleado'],
  async evaluar(ctx) {
    const { manager } = ctx;
    const grupoIds = ids(ctx.filas, 'grupoId'), claves = textos(ctx.filas, 'materiaClave'), empleados = textos(ctx.filas, 'numEmpleado');
    // Mismo orden de bloqueo que el resto del sistema: ciclo, plantel y grupo.
    const contexto = [...(await porId({ manager, bloquear: false }, Grupo, grupoIds)).values()];
    const orden = (valores: number[]) => [...new Set(valores)].sort((a, b) => a - b);
    const ciclos = await porId(ctx, CicloEscolar, orden(contexto.map((g) => g.cicloId)));
    const planteles = await porId(ctx, Plantel, orden(contexto.map((g) => g.plantelId)));
    const grupos = await porId(ctx, Grupo, grupoIds);
    const materias = new Map((await manager.getRepository(Materia).findBy({ clave: In(claves) })).map((m) => [m.clave.toUpperCase(), m]));
    const docentes = new Map((await manager.getRepository(Docente).findBy({ numEmpleado: In(empleados) })).map((d) => [d.numEmpleado.toUpperCase(), d]));
    const sedes = new Set((await manager.getRepository(UsuarioPlantel).find({
      where: { usuarioId: In([...docentes.values()].map((d) => d.usuarioId)), activo: true }, loadEagerRelations: false,
    })).map((s) => claveDe(s.usuarioId, s.plantelId)));
    const previas = new Map((await manager.getRepository(GrupoMateria).find({
      where: { grupoId: In(grupoIds), materiaId: In([...materias.values()].map((m) => m.id)) }, loadEagerRelations: false,
    })).map((g) => [claveDe(g.grupoId, g.materiaId), g]));
    const registrar = controlDuplicados([]);
    const planes = new Map<string, Promise<void>>();
    const exigirPlan = (grupo: Grupo, materiaId: number) => {
      const clave = claveDe(grupo.carreraId, grupo.periodoAcademicoId, materiaId);
      const revision = planes.get(clave) ?? exigirMateriaDePlan(manager, grupo.carreraId, materiaId).then(() => exigirMateriaPeriodoIua(manager, grupo, materiaId));
      planes.set(clave, revision);
      return revision;
    };

    return evaluarFilas(ctx.filas, this.columnas, async (fila) => {
      const claveMateria = (fila.materiaClave ?? '').trim().toUpperCase(), empleado = (fila.numEmpleado ?? '').trim().toUpperCase();
      if (!fila.grupoId || !claveMateria) throw new BadRequestException('Se requieren grupoId y materiaClave');
      const grupo = exigir(grupos.get(Number(fila.grupoId)), 'Grupo inexistente');
      exigirPlantel(ctx, planteles, grupo.plantelId);
      if (grupo.tipo === 'ESPECIAL') throw new ConflictException('Asigna materias desde Programas especiales');
      if (!grupo.activo || !['ACTIVO', 'PREPARACION'].includes(ciclos.get(grupo.cicloId)?.estado ?? '')) throw new ConflictException('El grupo debe estar activo y su ciclo activo o en preparación');
      const materia = materias.get(claveMateria);
      if (!materia?.activo) throw new ConflictException('La materia no existe o no está activa');
      const docente = empleado ? exigir(docentes.get(empleado), 'Docente inexistente') : null;
      if (docente && (docente.estatus !== 'ACTIVO' || !docente.usuario.activo)) throw new ConflictException('El docente no está activo');
      if (docente && !sedes.has(claveDe(docente.usuarioId, grupo.plantelId))) throw new ConflictException('El docente no está asignado al plantel del grupo');
      const clave = claveDe(grupo.id, materia.id), previa = previas.get(clave);
      if (previa && (!docente || previa.docenteId === docente.id)) throw new RegistroDuplicado('La materia ya está asignada al grupo: se omite');
      if (previa?.docenteId) throw new RegistroDuplicado('La materia ya tiene otro docente: se omite. Cámbialo desde Grupos');
      if (!previa) await exigirPlan(grupo, materia.id);
      registrar(clave);
      return { id: previa?.id ?? null, plantelId: grupo.plantelId, grupoId: grupo.id, materiaId: materia.id, docenteId: docente?.id ?? null };
    });
  },
  async guardar(ctx, validas) {
    const repo = ctx.manager.getRepository(GrupoMateria);
    const nuevas = validas.filter((a) => a.id === null), completadas = validas.filter((a) => a.id !== null);
    const guardadas = await repo.save(nuevas.map(({ grupoId, materiaId, docenteId }) => repo.create({ grupoId, materiaId, docenteId })), { chunk: 50 });
    for (const { id, docenteId } of completadas) await repo.update({ id: id! }, { docenteId });
    await auditar(ctx, 'ASIGNACIONES', [
      ...guardadas.map((g, i) => ({ id: g.id, plantelId: nuevas[i].plantelId })),
      ...completadas.map((a) => ({ id: a.id!, plantelId: a.plantelId })),
    ]);
  },
};
