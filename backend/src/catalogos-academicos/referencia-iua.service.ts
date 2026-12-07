import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import { CatalogoIua, ReferenciaIuaQueryDto } from './referencia-iua.dto';
import { PaginacionDto } from '../common/paginacion.dto';

type Valor = string | number | boolean | Date | null;
type Fila = Record<string, Valor>;
type Config = { campos: string[]; orden: string[]; buscar: string[]; carrera?: string };
const catalogos: Record<CatalogoIua, Config> = {
  campus: { campos: ['fila_origen','id_institucion','clave_campus','descripcion'], orden: ['fila_origen'], buscar: ['clave_campus','descripcion'] },
  carreras: { campos: ['id_institucion','id_nivel','id_carrera','clave_carrera','descripcion'], orden: ['id_institucion','id_carrera'], buscar: ['clave_carrera','descripcion'], carrera: 'id_carrera' },
  asignaturas: { campos: ['id_institucion','id_carrera','id_asignatura','clave_asignatura','descripcion','nota_origen'], orden: ['id_institucion','id_carrera','id_asignatura'], buscar: ['clave_asignatura','descripcion'], carrera: 'id_carrera' },
  rvoe: { campos: ['no_rvoe','fecha_rvoe','calif_minima','calif_maxima','minima_aprobatoria'], orden: ['no_rvoe'], buscar: ['no_rvoe'] },
  programas: { campos: ['id_institucion','clave_campus','id_carrera','id_asignatura','no_rvoe','fecha_rvoe','clave_plan','responsable_informado'], orden: ['id_institucion','id_carrera','id_asignatura'], buscar: ['no_rvoe','clave_campus','clave_plan'], carrera: 'id_carrera' },
  oferta_propuesta: { campos: ['fila_campus_destino','id_institucion','id_carrera_origen','rvoe_referencia','clave_plan_referencia','estado'], orden: ['fila_campus_destino','id_institucion','id_carrera_origen'], buscar: ['rvoe_referencia','clave_plan_referencia','estado'], carrera: 'id_carrera_origen' },
  instituciones: { campos: ['id_institucion','descripcion'], orden: ['id_institucion'], buscar: ['id_institucion','descripcion'] },
  catalogos: { campos: ['tipo','id_oficial','descripcion','abreviatura','nota'], orden: ['tipo','id_oficial'], buscar: ['tipo','id_oficial','descripcion'] },
  instrucciones: { campos: ['fila_origen','numero','campo','obligatorio','descripcion','hojas'], orden: ['fila_origen'], buscar: ['campo','obligatorio'] },
  notas_layout: { campos: ['hoja_origen','celda_origen','texto'], orden: ['hoja_origen','celda_origen'], buscar: ['hoja_origen','celda_origen'] },
};

@Injectable()
export class ReferenciaIuaService {
  constructor(private readonly ds: DataSource) {}

  private async paginar(qb: SelectQueryBuilder<Fila>, q: PaginacionDto) {
    const conteo = await qb.clone().select('COUNT(*)', 'total').orderBy().getRawOne<{ total: number | string }>();
    const datos = await qb.offset((q.pagina - 1) * q.porPagina).limit(q.porPagina).getRawMany<Fila>();
    return { datos, total: Number(conteo?.total ?? 0), pagina: q.pagina, porPagina: q.porPagina };
  }

  lotes(q: PaginacionDto) {
    const qb = this.ds.createQueryBuilder().from<Fila>('sep_iua_v2_lotes', 'r')
      .select('r.lote', 'lote').addSelect('r.archivo', 'archivo').addSelect('r.fecha_carga', 'fecha_carga')
      .orderBy('r.fecha_carga', 'DESC').addOrderBy('r.lote', 'ASC');
    return this.paginar(qb, q);
  }

  listar(tipo: CatalogoIua, q: ReferenciaIuaQueryDto) {
    const config = catalogos[tipo];
    if (!config || !q.lote) throw new BadRequestException('Selecciona un lote de referencia');
    if (q.idCarrera && !config.carrera) throw new BadRequestException('Este catálogo no admite filtro de carrera');
    const qb = this.ds.createQueryBuilder().from<Fila>('sep_iua_v2_' + tipo, 'r')
      .select(config.campos.map(c => 'r.' + c + ' AS ' + c)).where('r.lote = :lote', { lote: q.lote });
    if (tipo === CatalogoIua.PROGRAMAS) {
      qb.innerJoin('sep_iua_v2_asignaturas','a','a.lote=r.lote AND a.id_institucion=r.id_institucion AND a.id_carrera=r.id_carrera AND a.id_asignatura=r.id_asignatura')
        .innerJoin('sep_iua_v2_carreras','c','c.lote=r.lote AND c.id_institucion=r.id_institucion AND c.id_carrera=r.id_carrera')
        .leftJoin('sep_iua_v2_campus','cp','cp.lote=r.lote AND cp.id_institucion=r.id_institucion AND cp.clave_campus=r.clave_campus')
        .addSelect('a.clave_asignatura','clave_asignatura').addSelect('a.descripcion','asignatura')
        .addSelect('c.descripcion','carrera').addSelect('cp.descripcion','campus');
    }
    if (tipo === CatalogoIua.PROPUESTAS) {
      qb.innerJoin('sep_iua_v2_campus','cp','cp.lote=r.lote AND cp.fila_origen=r.fila_campus_destino AND cp.id_institucion=r.id_institucion')
        .innerJoin('sep_iua_v2_carreras','c','c.lote=r.lote AND c.id_institucion=r.id_institucion AND c.id_carrera=r.id_carrera_origen')
        .addSelect('cp.descripcion','campus').addSelect('c.descripcion','carrera');
    }
    if (q.idCarrera) qb.andWhere('r.' + config.carrera + ' = :carrera', { carrera: q.idCarrera });
    if (q.buscar?.trim()) {
      const termino = '%' + q.buscar.trim().toLowerCase().replace(/[!%_]/g, c => '!' + c) + '%';
      const campos = config.buscar.map(c => 'r.' + c);
      if (tipo === CatalogoIua.PROGRAMAS) campos.push('a.descripcion','a.clave_asignatura','c.descripcion','cp.descripcion');
      if (tipo === CatalogoIua.PROPUESTAS) campos.push('c.descripcion','cp.descripcion');
      qb.andWhere('(' + campos.map(c => 'LOWER(' + c + ') LIKE :termino ESCAPE \'!\'').join(' OR ') + ')', { termino });
    }
    for (const c of config.orden) qb.addOrderBy('r.' + c, 'ASC');
    return this.paginar(qb, q);
  }
}
