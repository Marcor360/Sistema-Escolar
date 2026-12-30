import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Alumno } from './alumno.entity';
import { Plantel } from './plantel.entity';
import { Usuario } from './usuario.entity';

export type TipoDocumento = 'CONSTANCIA' | 'KARDEX';

/** Constancia o kárdex emitido. El contenido queda fijo; el PDF se genera desde él en cada descarga. */
@Entity('documentos_emitidos')
@Index('uq_documento_codigo', ['codigo'], { unique: true })
@Index('idx_documento_alumno', ['alumnoId', 'id'])
@Check('ck_documento_tipo', "tipo IN ('CONSTANCIA','KARDEX')")
export class DocumentoEmitido {
  @PrimaryGeneratedColumn() id!: number;
  /** Código aleatorio del QR; no se deduce del folio. */
  @Column({ type: 'char', length: 32 }) codigo!: string;
  @Column({ type: String, length: 20 }) tipo!: TipoDocumento;
  @Column() alumnoId!: number;
  @ManyToOne(() => Alumno) @JoinColumn({ name: 'alumno_id' }) alumno!: Alumno;
  @Column() plantelId!: number;
  @ManyToOne(() => Plantel) @JoinColumn({ name: 'plantel_id' }) plantel!: Plantel;
  @Column({ type: 'text' }) contenidoJson!: string;
  @Column() emitidoPorId!: number;
  @ManyToOne(() => Usuario) @JoinColumn({ name: 'emitido_por_id' }) emitidoPor!: Usuario;
  @CreateDateColumn() createdAt!: Date;
  @Column({ type: 'datetime', nullable: true }) canceladoEn!: Date | null;
  @Column({ type: 'int', nullable: true }) canceladoPorId!: number | null;
  @ManyToOne(() => Usuario, { nullable: true }) @JoinColumn({ name: 'cancelado_por_id' }) canceladoPor!: Usuario | null;
  @Column({ type: String, length: 300, nullable: true }) motivoCancelacion!: string | null;
}
