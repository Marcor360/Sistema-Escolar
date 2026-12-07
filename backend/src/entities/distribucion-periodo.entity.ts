import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { MateriaCurricular } from './distribucion-plan.entity';
import { PeriodoAcademico } from './periodo-academico.entity';

@Entity('distribuciones_periodo')
export class DistribucionPeriodo {
  @PrimaryColumn() periodoAcademicoId!: number;
  @OneToOne(() => PeriodoAcademico) @JoinColumn({ name: 'periodo_academico_id' }) periodo!: PeriodoAcademico;
  @Column() revision!: number;
  @Column('simple-json') materias!: MateriaCurricular[];
}
