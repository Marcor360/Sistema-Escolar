import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { decimalTransformer } from '../common/decimal.transformer';
import { Actividad } from './actividad.entity';
import { Alumno } from './alumno.entity';

@Entity('entregas')
@Index('idx_entrega_alumno', ['alumnoId'])
@Unique('uq_entrega', ['actividadId', 'alumnoId'])
export class Entrega {
  @PrimaryGeneratedColumn() id!: number;
  @Column() actividadId!: number;
  @ManyToOne(() => Actividad, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'actividad_id' })
  actividad!: Actividad;
  @Column() alumnoId!: number;
  @ManyToOne(() => Alumno, { eager: true })
  @JoinColumn({ name: 'alumno_id' })
  alumno!: Alumno;
  @Column({ type: String, length: 3000, nullable: true }) respuestaTexto!: string | null;
  @Column({ type: String, length: 500, nullable: true }) comentarioAlumno!: string | null;
  @Column({ type: String, length: 200, nullable: true }) archivoNombre!: string | null;
  @Column({ type: String, length: 300, nullable: true }) archivoRuta!: string | null;
  @Column({ default: 100 }) escalaMaxima!: number;
  @Column('decimal', { precision: 9, scale: 6, nullable: true, transformer: decimalTransformer })
  calificacion!: number | null;
  @Column({ type: String, length: 500, nullable: true }) comentarioDocente!: string | null;
  @Column({ length: 15, default: 'ENTREGADA' }) estatus!: 'ENTREGADA' | 'CALIFICADA' | 'TARDE';
  /** Columna normal (no CreateDateColumn): se actualiza al reentregar una tarea. */
  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' }) fechaEntregado!: Date;
}
