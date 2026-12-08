import { EntityManager } from 'typeorm';
import {
  Alumno,
  BitacoraAcademica,
  DistribucionPeriodo,
  DistribucionPlanHistorial,
  Inscripcion,
  PeriodoAcademico,
  ResolucionEstudios,
  RevisionCurricularAlumno,
  SolicitudGrupoRegular,
} from '../entities';

/** Solo un ingreso inicial inequívoco puede heredar la revisión congelada del periodo. */
export async function vincularRevisionIngreso(m: EntityManager, s: SolicitudGrupoRegular, usuarioId: number) {
  const periodo = await m.findOneBy(PeriodoAcademico, {
    id: s.periodoAcademicoId, carreraId: s.carreraId, plantelId: s.plantelId, cicloId: s.cicloId, numero: 1,
  });
  if (!periodo) return;
  const copia = await m.findOneBy(DistribucionPeriodo, { periodoAcademicoId: periodo.id });
  if (!copia?.materias.length) return;

  const alumno = await m.findOne(Alumno, {
    where: { id: s.alumnoId }, loadEagerRelations: false, lock: { mode: 'pessimistic_write' },
  });
  if (!alumno || alumno.plantelId !== s.plantelId || alumno.estatus !== 'ACTIVO') return;
  if (await m.existsBy(RevisionCurricularAlumno, { alumnoId: s.alumnoId, carreraId: s.carreraId })) return;
  if (await m.existsBy(Inscripcion, { alumnoId: s.alumnoId })) return;
  if (await m.existsBy(ResolucionEstudios, { alumnoId: s.alumnoId })) return;
  if (!await m.existsBy(DistribucionPlanHistorial, { carreraId: s.carreraId, revision: copia.revision })) return;

  const evidencia = `Solicitud ordinaria #${s.id}; copia del periodo académico #${periodo.id}`;
  const fecha = new Date();
  await m.insert(RevisionCurricularAlumno, {
    alumnoId: s.alumnoId, carreraId: s.carreraId, revision: copia.revision, evidencia, usuarioId, fecha,
  });
  await m.insert(BitacoraAcademica, {
    plantelId: s.plantelId, usuarioId, entidadId: s.alumnoId,
    accion: 'REVISION_CURRICULAR_VINCULADA',
    detalle: `Plan ${s.carreraId} · revisión ${copia.revision} · ${evidencia}`, fecha,
  });
}
