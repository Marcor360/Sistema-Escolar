import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { CarreraPlan } from './carrera-plan.entity';

export interface MateriaCurricular {
  materiaId: number;
  periodo: number;
  tipo: 'OBLIGATORIA' | 'OPTATIVA';
  creditos: number;
  horas: number;
  requisitos: number[];
}
@Entity('distribuciones_plan')
export class DistribucionPlan {
  @PrimaryColumn() carreraId!: number;
  @OneToOne(() => CarreraPlan) @JoinColumn({ name: 'carrera_id' }) carrera!: CarreraPlan;
  @Column() revision!: number;
  @Column() duracion!: number;
  @Column({ length: 80 }) modalidad!: string;
  @Column({ length: 16 }) periodicidad!: string;
  @Column({ length: 300 }) fuente!: string;
  @Column('simple-json') materias!: MateriaCurricular[];
}
