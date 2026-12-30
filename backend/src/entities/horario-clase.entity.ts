import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { GrupoMateria } from './grupo-materia.entity';
import { Salon } from './salon.entity';

/** Sesión semanal de una clase. Las horas se guardan en minutos desde la medianoche del plantel. */
@Entity('horarios_clase')
@Index('idx_horario_clase', ['grupoMateriaId'])
@Index('idx_horario_salon_dia', ['salonId', 'diaSemana'])
@Check('ck_horario_dia', 'dia_semana BETWEEN 1 AND 7')
@Check('ck_horario_intervalo', 'inicio_minuto >= 0 AND fin_minuto > inicio_minuto AND fin_minuto < 1440')
export class HorarioClase {
  @PrimaryGeneratedColumn() id!: number;
  @Column() grupoMateriaId!: number;
  @ManyToOne(() => GrupoMateria, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'grupo_materia_id' }) grupoMateria!: GrupoMateria;
  @Column({ type: 'int', nullable: true }) salonId!: number | null;
  @ManyToOne(() => Salon, { nullable: true }) @JoinColumn({ name: 'salon_id' }) salon!: Salon | null;
  /** 1 = lunes … 7 = domingo. */
  @Column() diaSemana!: number;
  @Column() inicioMinuto!: number;
  @Column() finMinuto!: number;
}
