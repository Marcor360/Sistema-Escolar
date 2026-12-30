import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { Usuario } from './usuario.entity';

/** Verificación en dos pasos de una cuenta. El secreto se guarda cifrado con MFA_CLAVE. */
@Entity('auth_segundo_factor')
export class SegundoFactor {
  @PrimaryColumn({ type: 'int' }) usuarioId!: number;
  @Column({ length: 160 }) secreto!: string;
  @Column({ default: false }) activo!: boolean;
  /** Último intervalo TOTP aceptado: impide reutilizar un código. */
  @Column({ type: 'int', default: 0 }) ultimoPaso!: number;
  @Column({ type: 'int', default: 0 }) intentos!: number;
  @Column({ type: Date, nullable: true }) bloqueadoHasta!: Date | null;

  @OneToOne(() => Usuario, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'usuario_id' })
  usuario!: Usuario;
}
