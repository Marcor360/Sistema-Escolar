import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { Plantel } from './plantel.entity';

@Entity('salones')
@Unique('uq_salon_plantel_nombre', ['plantelId', 'nombre'])
@Check('ck_salon_capacidad', 'capacidad IS NULL OR capacidad BETWEEN 1 AND 10000')
export class Salon {
  @PrimaryGeneratedColumn() id!: number;
  @Column() plantelId!: number;
  @ManyToOne(() => Plantel) @JoinColumn({ name: 'plantel_id' }) plantel!: Plantel;
  @Column({ length: 60 }) nombre!: string;
  @Column({ type: 'int', nullable: true }) capacidad!: number | null;
  @Column({ default: true }) activo!: boolean;
}
