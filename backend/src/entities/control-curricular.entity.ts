import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { CarreraPlan } from './carrera-plan.entity';
import { Alumno } from './alumno.entity';
import { Materia } from './materia.entity';
@Entity('rvoe_versiones')
@Unique('uq_rvoe_vigencia', ['carreraId', 'desde'])
export class RvoeVersion {
  @PrimaryGeneratedColumn() id!: number;
  @Column() carreraId!: number;
  @ManyToOne(() => CarreraPlan) @JoinColumn({ name: 'carrera_id' }) carrera!: CarreraPlan;
  @Column({ length: 40 }) numero!: string;
  @Column({ type: 'date' }) desde!: string;
  @Column({ length: 300 }) evidencia!: string;
  @Column() usuarioId!: number;
}
@Entity('resoluciones_estudios')
@Unique('uq_resolucion_estudios', ['alumnoId', 'carreraId', 'materiaId', 'folio'])
export class ResolucionEstudios {
  @PrimaryGeneratedColumn() id!: number;
  @Column() alumnoId!: number;
  @ManyToOne(() => Alumno) @JoinColumn({ name: 'alumno_id' }) alumno!: Alumno;
  @Column() carreraId!: number;
  @ManyToOne(() => CarreraPlan) @JoinColumn({ name: 'carrera_id' }) carrera!: CarreraPlan;
  @Column() materiaId!: number;
  @ManyToOne(() => Materia) @JoinColumn({ name: 'materia_id' }) materia!: Materia;
  @Column({ length: 20 }) tipo!: string;
  @Column({ length: 80 }) folio!: string;
  @Column({ type: 'date' }) fecha!: string;
  @Column({ length: 300 }) procedencia!: string;
  @Column({ length: 300, type: String, nullable: true }) autoridadEmisora!: string | null;
  @Column({ length: 300, type: String, nullable: true }) referenciaDocumental!: string | null;
  @Column({ type: String, length: 20, nullable: true }) revisionDocumental!: 'VALIDADA' | 'OBSERVADA' | null;
  @Column({ default: 0 }) revisionNumero!: number;
  @Column({ type: String, length: 300, nullable: true }) revisionEvidencia!: string | null;
  @Column({ type: 'int', nullable: true }) revisionUsuarioId!: number | null;
  @Column({ type: Date, nullable: true }) revisionFecha!: Date | null;
  @Column() usuarioId!: number;
}

@Entity('certificacion_planes')
@Unique('uq_certificacion_plan', ['carreraId'])
export class CertificacionPlan {
  @PrimaryGeneratedColumn() id!: number;
  @Column() carreraId!: number;
  @ManyToOne(() => CarreraPlan) @JoinColumn({ name: 'carrera_id' }) carrera!: CarreraPlan;
  @Column() revision!: number;
  @Column() decimalesPromedio!: number;
  @Column({ length: 300 }) evidencia!: string;
  @Column('simple-json') asignaturas!: {
    clave: string;
    idAsignatura: string;
    idTipoAsignatura: string;
    creditos: string;
  }[];
}
