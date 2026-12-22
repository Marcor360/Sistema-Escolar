import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import { CatalogoIua, ReferenciaIuaQueryDto } from './referencia-iua.dto';
import { PaginacionDto } from '../common/paginacion.dto';
import { DistribucionPlan, Materia } from '../entities';
import { diagnosticarReferencia, CarreraReferencia, AsignaturaReferencia, RelacionReferencia, PublicacionReferencia, MallaReferencia, PropuestaReferencia } from './diagnostico-referencia-iua';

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

  async diagnostico(lote: string) {
    return this.ds.transaction('REPEATABLE READ', async manager => {
      const origen = await manager.createQueryBuilder().from('sep_iua_v2_lotes', 'l')
        .select('l.archivo', 'archivo').where('l.lote=:lote', { lote }).getRawOne<{ archivo: string }>();
      if (!origen) throw new NotFoundException('Lote de referencia no encontrado');
      // El importador limita cada hoja a 5000 filas. No devuelve un informe truncado.
      const limite = 5001;
      const base = (tabla: string, orden: string[]) => {
        const qb = manager.createQueryBuilder().from(tabla, 'r')
          .where('r.lote=:lote AND r.id_institucion=:institucion', { lote, institucion: '20401' });
        for (const campo of orden) qb.addOrderBy('r.' + campo, 'ASC');
        return qb.limit(limite);
      };
      const carreras = await base('sep_iua_v2_carreras', ['id_carrera'])
        .select(['r.id_carrera AS idCarrera', 'r.descripcion AS nombre', 'r.id_nivel AS nivel']).getRawMany<CarreraReferencia>();
      const asignaturas = await base('sep_iua_v2_asignaturas', ['id_carrera', 'id_asignatura'])
        .select(['r.id_carrera AS idCarrera', 'r.id_asignatura AS idAsignatura', 'r.clave_asignatura AS clave', 'r.descripcion AS nombre']).getRawMany<AsignaturaReferencia>();
      const programas = await base('sep_iua_v2_programas', ['id_carrera', 'id_asignatura'])
        .innerJoin('sep_iua_v2_carreras', 'c', 'c.lote=r.lote AND c.id_institucion=r.id_institucion AND c.id_carrera=r.id_carrera')
        .leftJoin('sep_iua_v2_campus', 'cp', 'cp.lote=r.lote AND cp.id_institucion=r.id_institucion AND cp.clave_campus=r.clave_campus')
        .leftJoin('sep_iua_campus_vinculos', 'vc', 'vc.lote=cp.lote AND vc.id_institucion=cp.id_institucion AND vc.fila_campus=cp.fila_origen')
        .leftJoin('sep_iua_nivel_vinculos', 'vn', 'vn.lote=vc.lote AND vn.id_institucion=vc.id_institucion AND vn.fila_campus=vc.fila_campus AND vn.id_nivel=c.id_nivel')
        .select(['r.id_carrera AS idCarrera', 'r.id_asignatura AS idAsignatura', 'r.clave_campus AS campus', 'r.no_rvoe AS rvoe', 'vc.plantel_id AS plantelId', 'vn.nivel_id AS nivelId']).addSelect('r.clave_plan', 'plan').getRawMany<RelacionReferencia>();
      const propuestas = await base('sep_iua_v2_oferta_propuesta', ['id_carrera_origen', 'fila_campus_destino'])
        .select(['r.id_carrera_origen AS idCarrera', 'r.fila_campus_destino AS filaCampus', 'r.rvoe_referencia AS rvoe', 'r.estado AS estado']).addSelect('r.clave_plan_referencia', 'plan').getRawMany<PropuestaReferencia>();
      const publicaciones = await base('sep_iua_publicaciones', ['id_carrera'])
        .leftJoin('sep_iua_v2_campus', 'cp', 'cp.lote=r.lote AND cp.id_institucion=r.id_institucion AND cp.fila_origen=r.fila_campus')
        .select(['r.id_carrera AS idCarrera', 'r.carrera_id AS carreraId', 'r.no_rvoe AS rvoe', 'cp.clave_campus AS campus']).getRawMany<PublicacionReferencia>();
      const malla = await manager.createQueryBuilder().from('sep_iua_malla', 'v')
        .innerJoin('sep_iua_publicaciones', 'p', 'p.carrera_id=v.carrera_id')
        .innerJoin(Materia, 'm', 'm.id=v.materia_id')
        .select(['v.carrera_id AS carreraId', 'v.materia_id AS materiaId', 'v.id_asignatura AS idAsignatura', 'v.clave_oficial AS clave', 'm.activo AS activa'])
        .where('p.lote=:lote AND p.id_institucion=:institucion', { lote, institucion: '20401' })
        .orderBy('v.carrera_id', 'ASC').addOrderBy('v.id_asignatura', 'ASC').limit(limite).getRawMany<MallaReferencia>();
      const distribuciones = await manager.getRepository(DistribucionPlan).createQueryBuilder('d')
        .innerJoin('sep_iua_publicaciones', 'p', 'p.carrera_id=d.carrera_id')
        .where('p.lote=:lote AND p.id_institucion=:institucion', { lote, institucion: '20401' })
        .orderBy('d.carrera_id', 'ASC').limit(limite).getMany();
      if ([carreras, asignaturas, programas, propuestas, publicaciones, malla, distribuciones].some(f => f.length >= limite))
        throw new BadRequestException('El lote supera el límite de diagnóstico; solicita una revisión controlada');
      return diagnosticarReferencia({ lote, archivo: origen.archivo, carreras, asignaturas, programas, propuestas, publicaciones,
        malla: malla.map(f => ({ ...f, activa: Number(f.activa) === 1 })), distribuciones });
    });
  }

  async ofertas(q:ReferenciaIuaQueryDto) {
    if(!q.lote)throw new BadRequestException('Selecciona un lote');
    const qb=this.ds.createQueryBuilder().from<Fila>('sep_iua_v2_carreras','c')
      .innerJoin('sep_iua_v2_programas','p','p.lote=c.lote AND p.id_institucion=c.id_institucion AND p.id_carrera=c.id_carrera')
      .innerJoin('sep_iua_v2_catalogos','n','n.lote=c.lote AND n.tipo=:tipo AND n.id_oficial=c.id_nivel',{tipo:'NIVEL'})
      .leftJoin('sep_iua_v2_campus','cp','cp.lote=p.lote AND cp.id_institucion=p.id_institucion AND cp.clave_campus=p.clave_campus')
      .leftJoin('sep_iua_campus_vinculos','vc','vc.lote=cp.lote AND vc.fila_campus=cp.fila_origen AND vc.id_institucion=cp.id_institucion')
      .leftJoin('sep_iua_nivel_vinculos','vn','vn.lote=vc.lote AND vn.fila_campus=vc.fila_campus AND vn.id_institucion=vc.id_institucion AND vn.id_nivel=c.id_nivel')
      .leftJoin('sep_iua_publicaciones','pub','pub.lote=c.lote AND pub.id_institucion=c.id_institucion AND pub.id_carrera=c.id_carrera')
      .where('c.lote=:lote AND c.id_institucion=:institucion',{lote:q.lote,institucion:'20401'});
    if(q.idCarrera)qb.andWhere('c.id_carrera=:idCarrera',{idCarrera:q.idCarrera});
    if(q.buscar?.trim())qb.andWhere('LOWER(c.descripcion) LIKE :buscar ESCAPE \'!\'',{buscar:'%'+q.buscar.trim().toLowerCase().replace(/[!%_]/g,c=>'!'+c)+'%'});
    const total=await qb.clone().select('COUNT(DISTINCT c.id_carrera)','total').getRawOne<{total:string|number}>();
    const campos=['c.id_carrera','c.descripcion','c.clave_carrera','c.id_nivel','n.descripcion','cp.fila_origen','cp.descripcion','p.clave_campus','p.no_rvoe','p.clave_plan','vc.plantel_id','vn.nivel_id','pub.carrera_id'];
    const alias=['id_carrera','carrera','clave_carrera','id_nivel','nivel','fila_campus','campus','clave_campus','no_rvoe','clave_plan','plantel_id','nivel_id','carrera_id'];
    qb.select(campos.map((c,i)=>c+' AS '+alias[i])).addSelect('COUNT(*)','materias');
    campos.forEach(c=>qb.addGroupBy(c));
    const datos=await qb.orderBy('c.id_carrera','ASC').offset((q.pagina-1)*q.porPagina).limit(q.porPagina).getRawMany<Fila>();
    return {datos,total:Number(total?.total??0),pagina:q.pagina,porPagina:q.porPagina};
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
