import { Column, Entity, JoinColumn, ManyToOne, OneToOne, PrimaryColumn } from 'typeorm';
import { CarreraPlan } from './carrera-plan.entity';
import { Usuario } from './usuario.entity';
import { Alumno } from './alumno.entity';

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

/** Instantánea de una revisión guardada; no se modifica al editar el plan vigente. */
@Entity('distribuciones_plan_historial')
export class DistribucionPlanHistorial {
  @PrimaryColumn() carreraId!: number;
  @PrimaryColumn() revision!: number;
  @ManyToOne(() => CarreraPlan) @JoinColumn({ name: 'carrera_id' }) carrera!: CarreraPlan;
  @Column() duracion!: number;
  @Column({ length: 80 }) modalidad!: string;
  @Column({ length: 16 }) periodicidad!: string;
  @Column({ length: 300 }) fuente!: string;
  @Column('simple-json') materias!: MateriaCurricular[];
  @Column({ type: 'int', nullable: true }) usuarioId!: number | null;
  @ManyToOne(() => Usuario, { nullable: true }) @JoinColumn({ name: 'usuario_id' }) usuario!: Usuario | null;
  @Column({ type: Date, nullable: true }) fecha!: Date | null;
}

@Entity('revisiones_curriculares_alumno')
export class RevisionCurricularAlumno {
  @PrimaryColumn() alumnoId!: number;
  @PrimaryColumn() carreraId!: number;
  @Column() revision!: number;
  @Column({ length: 300 }) evidencia!: string;
  @Column() usuarioId!: number;
  @Column({ type: Date }) fecha!: Date;
  @ManyToOne(() => Alumno) @JoinColumn({ name: 'alumno_id' }) alumno!: Alumno;
  @ManyToOne(() => Usuario) @JoinColumn({ name: 'usuario_id' }) usuario!: Usuario;
  @ManyToOne(() => DistribucionPlanHistorial) @JoinColumn([
    { name: 'carrera_id', referencedColumnName: 'carreraId' },
    { name: 'revision', referencedColumnName: 'revision' },
  ]) distribucion!: DistribucionPlanHistorial;
}
