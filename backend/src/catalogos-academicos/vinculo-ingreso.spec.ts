import type { EntityManager } from 'typeorm';
import {
  Alumno, BitacoraAcademica, DistribucionPeriodo, DistribucionPlanHistorial,
  Inscripcion, PeriodoAcademico, ResolucionEstudios, RevisionCurricularAlumno, SolicitudGrupoRegular,
} from '../entities';
import { stub } from '../test-utils/stub';
import { vincularRevisionIngreso } from './vinculo-ingreso';

const solicitud = stub<SolicitudGrupoRegular>({
  id: 10, alumnoId: 11, plantelId: 12, carreraId: 13, periodoAcademicoId: 14, cicloId: 15,
});

function preparar(opciones: { sinPeriodo?: boolean; sinCopia?: boolean; sinHistorial?: boolean; anterior?: boolean; resolucion?: boolean; vinculado?: boolean } = {}) {
  const findOneBy = jest.fn().mockImplementation((entidad: unknown) => {
    if (entidad === PeriodoAcademico) return opciones.sinPeriodo ? null : { id: 14 };
    if (entidad === DistribucionPeriodo) return opciones.sinCopia ? null : { revision: 2, materias: [{ materiaId: 20 }] };
    return null;
  });
  const findOne = jest.fn().mockResolvedValue({ id: 11, plantelId: 12, estatus: 'ACTIVO' });
  const existsBy = jest.fn().mockImplementation((entidad: unknown) =>
    entidad === DistribucionPlanHistorial ? !opciones.sinHistorial :
    entidad === Inscripcion ? !!opciones.anterior :
    entidad === ResolucionEstudios ? !!opciones.resolucion :
    entidad === RevisionCurricularAlumno ? !!opciones.vinculado : false);
  const insert = jest.fn().mockResolvedValue(undefined);
  return { m: stub<EntityManager>({ findOneBy, findOne, existsBy, insert }), findOneBy, findOne, existsBy, insert };
}

describe('Vinculación curricular en primer ingreso', () => {
  it('registra únicamente la revisión congelada y la evidencia de la solicitud', async () => {
    const f = preparar();
    await vincularRevisionIngreso(f.m, solicitud, 16);
    expect(f.findOneBy).toHaveBeenCalledWith(PeriodoAcademico, { id: 14, carreraId: 13, plantelId: 12, cicloId: 15, numero: 1 });
    expect(f.findOne).toHaveBeenCalledWith(Alumno, expect.objectContaining({ lock: { mode: 'pessimistic_write' } }));
    expect(f.insert).toHaveBeenCalledWith(RevisionCurricularAlumno, expect.objectContaining({
      alumnoId: 11, carreraId: 13, revision: 2, usuarioId: 16, evidencia: 'Solicitud ordinaria #10; copia del periodo académico #14',
    }));
    expect(f.insert).toHaveBeenCalledWith(BitacoraAcademica, expect.objectContaining({ plantelId: 12, accion: 'REVISION_CURRICULAR_VINCULADA' }));
  });
  it.each([
    { sinPeriodo: true }, { sinCopia: true }, { sinHistorial: true },
    { anterior: true }, { resolucion: true }, { vinculado: true },
  ])('no cambia expedientes sin antecedentes inequívocos: %j', async opciones => {
    const f = preparar(opciones);
    await vincularRevisionIngreso(f.m, solicitud, 16);
    expect(f.insert).not.toHaveBeenCalled();
  });
});
