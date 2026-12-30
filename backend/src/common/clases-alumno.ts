import { EntityManager, In } from 'typeorm';
import { GrupoMateria } from '../entities/grupo-materia.entity';
import { Inscripcion } from '../entities/inscripcion.entity';
import { clasesRecursadas } from '../recursamientos/acceso-recursamiento';
import { inscripcionVigente } from './contexto-academico';

/** Clases que el alumno cursa hoy: las de sus grupos inscritos y las que recursa. */
export async function clasesDeAlumno(manager: EntityManager, alumnoId: number): Promise<number[]> {
  const inscripciones = await manager.getRepository(Inscripcion).find({
    where: { ...inscripcionVigente, alumnoId },
    select: { id: true, grupoId: true },
    loadEagerRelations: false,
  });
  const recursadas = await clasesRecursadas(manager, alumnoId);
  if (!inscripciones.length) return recursadas;
  const delGrupo = await manager.getRepository(GrupoMateria).find({
    where: { grupoId: In(inscripciones.map((i) => i.grupoId)) },
    select: { id: true },
    loadEagerRelations: false,
  });
  return [...new Set([...delGrupo.map((c) => c.id), ...recursadas])];
}
