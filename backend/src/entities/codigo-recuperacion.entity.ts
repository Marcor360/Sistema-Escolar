import { Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Usuario } from './usuario.entity';

/** Código de un solo uso para entrar sin el teléfono; se borra al usarlo. */
@Entity('auth_codigos_recuperacion')
export class CodigoRecuperacion {
  @PrimaryColumn({ type: 'int' }) usuarioId!: number;
  @PrimaryColumn({ length: 64 }) huella!: string;

  @ManyToOne(() => Usuario, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'usuario_id' })
  usuario!: Usuario;
}
