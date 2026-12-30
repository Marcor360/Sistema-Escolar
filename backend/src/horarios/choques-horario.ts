import { ConflictException } from '@nestjs/common';
import { Brackets, EntityManager } from 'typeorm';
import { CicloEscolar } from '../entities/ciclo-escolar.entity';
import { HorarioClase } from '../entities/horario-clase.entity';
import { aHora, DIAS, OcupacionClase, recursosEnChoque } from './reglas-horario';

type Sesion = OcupacionClase & Pick<HorarioClase, 'diaSemana' | 'inicioMinuto' | 'finMinuto'> & { cicloId: number };

/** Serializa los cambios de horario del ciclo. Debe ser la primera lectura de la transacción. */
export async function bloquearHorariosDelCiclo(manager: EntityManager, cicloId: number): Promise<void> {
  await manager.getRepository(CicloEscolar).findOne({ where: { id: cicloId }, lock: { mode: 'pessimistic_write' } });
}

export async function exigirSinChoques(manager: EntityManager, sesion: Sesion, omitirId?: number): Promise<void> {
  const qb = manager.getRepository(HorarioClase).createQueryBuilder('h')
    .innerJoinAndSelect('h.grupoMateria', 'gm').innerJoinAndSelect('gm.grupo', 'g').innerJoinAndSelect('gm.materia', 'm')
    .where('g.ciclo_id = :ciclo AND g.activo = :activo', { ciclo: sesion.cicloId, activo: true })
    .andWhere('h.dia_semana = :dia AND h.inicio_minuto < :fin AND h.fin_minuto > :inicio', {
      dia: sesion.diaSemana, inicio: sesion.inicioMinuto, fin: sesion.finMinuto,
    })
    .andWhere(new Brackets((o) => {
      o.where('gm.grupo_id = :grupo', { grupo: sesion.grupoId });
      if (sesion.docenteId !== null) o.orWhere('gm.docente_id = :docente', { docente: sesion.docenteId });
      if (sesion.salonId !== null) o.orWhere('h.salon_id = :salon', { salon: sesion.salonId });
    }));
  if (omitirId) qb.andWhere('h.id <> :omitirId', { omitirId });
  const existente = await qb.orderBy('h.inicio_minuto', 'ASC').addOrderBy('h.id', 'ASC').getOne();
  if (!existente) return;
  const { grupo, materia, grupoId, docenteId } = existente.grupoMateria;
  const recursos = recursosEnChoque(sesion, { grupoId, docenteId, salonId: existente.salonId });
  throw new ConflictException(
    `Choque de horario en ${recursos.join(' y ')}: ${materia.nombre} (${grupo.nombre}), ` +
    `${DIAS[existente.diaSemana - 1]} de ${aHora(existente.inicioMinuto)} a ${aHora(existente.finMinuto)}`,
  );
}

/** Un docente nuevo hereda las sesiones de la clase; ninguna puede coincidir con las que ya imparte. */
export async function exigirDocenteDisponible(
  manager: EntityManager, clase: { id: number; grupoId: number; cicloId: number }, docenteId: number,
): Promise<void> {
  const sesiones = await manager.getRepository(HorarioClase).findBy({ grupoMateriaId: clase.id });
  for (const { id, diaSemana, inicioMinuto, finMinuto, salonId } of sesiones) {
    await exigirSinChoques(manager, {
      cicloId: clase.cicloId, grupoId: clase.grupoId, docenteId, salonId, diaSemana, inicioMinuto, finMinuto,
    }, id);
  }
}
