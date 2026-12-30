import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { JwtUser } from '../common/current-user.decorator';
import { UsuarioPlantel } from '../entities/usuario-plantel.entity';

/**
 * Alcance por plantel. Dentro de una transacción hay que pasar su `manager`: pedir otra
 * conexión mientras se retiene una agota el pool y bloquea toda la API bajo carga.
 */
@Injectable()
export class ScopeService {
  constructor(
    @InjectRepository(UsuarioPlantel)
    private readonly usuarioPlanteles: Repository<UsuarioPlantel>,
  ) {}

  async plantelesDe(user: JwtUser, manager?: EntityManager): Promise<number[] | null> {
    if (user.roles.includes('SUPERADMIN')) return null;
    const repo = manager?.getRepository(UsuarioPlantel) ?? this.usuarioPlanteles;
    const asignaciones = await repo.find({
      where: { usuarioId: user.sub, activo: true },
      select: { plantelId: true }, loadEagerRelations: false,
    });
    return asignaciones.map((a) => a.plantelId);
  }

  async resolverFiltro(user: JwtUser, plantelId?: number, manager?: EntityManager): Promise<number[] | null> {
    const permitidos = await this.plantelesDe(user, manager);
    if (permitidos === null) return plantelId ? [plantelId] : null;
    if (plantelId !== undefined) {
      if (!permitidos.includes(plantelId)) {
        throw new ForbiddenException('El plantel solicitado está fuera de tu alcance');
      }
      return [plantelId];
    }
    if (permitidos.length === 0) throw new ForbiddenException('No tienes planteles asignados');
    return permitidos;
  }

  async validarGestion(user: JwtUser, plantelId: number | null | undefined, manager?: EntityManager) {
    if (!plantelId) throw new ForbiddenException('El plantel es obligatorio');
    return this.resolverFiltro(user, plantelId, manager);
  }

  condicion(ids: number[] | null) {
    return ids === null ? undefined : In(ids);
  }
}
