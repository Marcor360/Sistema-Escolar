import { ConflictException } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import {
  DistribucionPeriodo,
  DistribucionPlan,
  GrupoMateria,
  PeriodoAcademico,
  Materia,
  MateriaContexto,
  MateriaCurricular,
} from '../entities';

export async function distribucionDelPeriodo(m: EntityManager, periodo: PeriodoAcademico) {
  const copia = await m.findOneBy(DistribucionPeriodo, { periodoAcademicoId: periodo.id });
  if (copia) return { revision: copia.revision, materias: copia.materias, guardada: true };
  const plan = await m.findOneBy(DistribucionPlan, { carreraId: periodo.carreraId });
  if (!plan) return { revision: 0, materias: [], guardada: false };
  if (periodo.tipo !== plan.periodicidad || periodo.numero > plan.duracion)
    throw new ConflictException('El tipo o número de periodo es incompatible con la distribución del plan');
  return {
    revision: plan.revision,
    materias: plan.materias.filter((a) => a.periodo === periodo.numero),
    guardada: false,
  };
}

export async function prepararPeriodo(m: EntityManager, periodo: PeriodoAcademico) {
  const { revision, materias, guardada } = await distribucionDelPeriodo(m, periodo);
  if (
    materias.length &&
    (await m.countBy(Materia, { id: In(materias.map((a) => a.materiaId)), activo: true })) !== materias.length
  )
    throw new ConflictException('La distribución incluye materias inactivas. Revisa el plan');
  if (materias.length && !guardada) {
    await m.insert(DistribucionPeriodo, { periodoAcademicoId: periodo.id, revision, materias });
    await vincularPeriodo(m, periodo.id, materias);
  }
  return materias;
}

async function vincularPeriodo(m: EntityManager, periodoAcademicoId: number, materias: MateriaCurricular[]) {
  if (!materias.length) return;
  const previas = await m.findBy(MateriaContexto, { periodoAcademicoId });
  const ids = new Set(previas.map((p) => p.materiaId));
  const nuevas = materias
    .filter((a) => !ids.has(a.materiaId))
    .map(({ materiaId }) => ({ materiaId, periodoAcademicoId, activo: true }));
  if (nuevas.length) await m.getRepository(MateriaContexto).save(nuevas, { chunk: 100 });
}

export async function cargarMateriasDelGrupo(m: EntityManager, grupoId: number, periodoId: number) {
  const periodo = await m.findOneByOrFail(PeriodoAcademico, { id: periodoId });
  const materias = await prepararPeriodo(m, periodo);
  const clases = materias
    .filter((a) => a.tipo === 'OBLIGATORIA')
    .map(({ materiaId }) => ({ grupoId, materiaId, docenteId: null }));
  if (clases.length) await m.getRepository(GrupoMateria).save(clases, { chunk: 100 });
}
