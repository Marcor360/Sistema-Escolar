import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { BitacoraFinanciera } from '../entities/bitacora-financiera.entity';
import { OrdenPago } from '../entities/orden-pago.entity';
import { ScopeService } from '../planteles/scope.service';
import { PaginacionDto } from '../common/paginacion.dto';
import { JwtUser } from '../common/current-user.decorator';

export const COBRO_SIN_CONCILIAR = 'COBRO_SIN_CONCILIAR';

/** Única responsabilidad: registrar y consultar movimientos financieros. */
@Injectable()
export class BitacoraFinancieraService {
  constructor(
    @InjectRepository(BitacoraFinanciera)
    private readonly repo: Repository<BitacoraFinanciera>,
    private readonly scope: ScopeService,
  ) {}

  registrar(
    usuarioId: number | null, accion: string, entidad: string, entidadId: number | null,
    detalle: string, plantelId: number | null = null, manager?: EntityManager,
  ) {
    const repo = manager?.getRepository(BitacoraFinanciera) ?? this.repo;
    return repo.insert({ usuarioId, plantelId, accion, entidad, entidadId, detalle: detalle.slice(0, 500) });
  }

  /** Openpay repite avisos: registra cada cobro una sola vez y devuelve si es nuevo. */
  async registrarCobroSinConciliar(orden: { id: number; plantelId: number } | null, detalle: string) {
    return this.repo.manager.transaction(async (manager) => {
      // El bloqueo de la orden serializa los avisos simultáneos del mismo cobro.
      if (orden) await manager.getRepository(OrdenPago).findOne({
        where: { id: orden.id }, select: { id: true }, loadEagerRelations: false, lock: { mode: 'pessimistic_write' },
      });
      if (await manager.getRepository(BitacoraFinanciera).existsBy({ accion: COBRO_SIN_CONCILIAR, detalle })) return false;
      await this.registrar(null, COBRO_SIN_CONCILIAR, 'orden_pago', orden?.id ?? null, detalle, orden?.plantelId ?? null, manager);
      return true;
    });
  }

  async ordenesConCobroSinConciliar(ordenIds: number[]) {
    if (!ordenIds.length) return new Set<number>();
    const registros = await this.repo.findBy({ accion: COBRO_SIN_CONCILIAR, entidad: 'orden_pago', entidadId: In(ordenIds) });
    return new Set(registros.map((r) => r.entidadId));
  }

  async listar(user: JwtUser) {
    const planteles = await this.scope.resolverFiltro(user);
    return this.repo.find({
      ...(planteles === null ? {} : { where: { plantelId: In(planteles) } }),
      order: { createdAt: 'DESC' }, take: 300,
    });
  }
  async resoluciones(user: JwtUser, query: PaginacionDto) {
    const planteles = await this.scope.resolverFiltro(user);
    const [datos, total] = await this.repo.findAndCount({
      where: {
        accion: In(['CONCILIAR_ORDEN', 'CONCILIAR_PAGO', COBRO_SIN_CONCILIAR]),
        ...(planteles === null ? {} : { plantelId: In(planteles) }),
      },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (query.pagina - 1) * query.porPagina, take: query.porPagina,
    });
    return { datos, total, pagina: query.pagina, porPagina: query.porPagina };
  }

}
