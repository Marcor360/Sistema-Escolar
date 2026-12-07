import { insertarIua } from './escritura-iua';
import { ConciliarIuaDto } from './conciliacion-iua.dto';
import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { BitacoraAcademica, CarreraPlan, Materia, NivelAcademico, Plantel } from '../entities';
import { JwtUser } from '../common/current-user.decorator';
import { esConflictoUnico, esConflictoTransaccional } from '../academico/conflictos';
import { PublicarIuaDto } from './publicacion-iua.dto';

type Programa = { calif_maxima:number;  id_asignatura: number; clave_asignatura: string; asignatura: string; carrera: string; id_nivel: string; clave_carrera: string | null; clave_plan: string; clave_campus: string | null; fila_campus: number | null; campus: string | null; nivel: string; no_rvoe: string };

export async function exigirMateriaDePlan(m: EntityManager, carreraId: number | null | undefined, materiaId: number) {
  if (!carreraId) return;
  const publicado = await m.createQueryBuilder().from('sep_iua_publicaciones','p').select('p.carrera_id','id').where('p.carrera_id = :carreraId',{ carreraId }).getRawOne();
  if (!publicado) return;
  const vinculo = await m.createQueryBuilder().from('sep_iua_malla','v').select('v.materia_id','id').where('v.carrera_id = :carreraId AND v.materia_id = :materiaId',{ carreraId, materiaId }).getRawOne();
  if (!vinculo) throw new ConflictException('La materia no pertenece al programa de estudios publicado');
}

@Injectable()
export class PublicacionIuaService {
  constructor(private readonly ds: DataSource) {}
  async conciliar(dto:ConciliarIuaDto,user:JwtUser) {
    try{return await this.ds.transaction(async m=>{
      const plantel=await m.getRepository(Plantel).findOne({where:{id:dto.plantelId},loadEagerRelations:false,lock:{mode:'pessimistic_write'}});
      const nivel=await m.getRepository(NivelAcademico).findOneBy({id:dto.nivelId,plantelId:dto.plantelId,activo:true});
      if(!plantel?.activo||!nivel||dto.evidencia.trim().length<8)throw new ConflictException('Selecciona plantel y nivel activos e indica evidencia de correspondencia');
      const parametros={lote:dto.lote,fila:dto.filaCampus,institucion:'20401',idNivel:dto.idNivel};
      const cp=await m.createQueryBuilder().from('sep_iua_v2_campus','c').select('c.fila_origen','id').where('c.lote=:lote AND c.fila_origen=:fila AND c.id_institucion=:institucion',parametros).getRawOne();
      const n=await m.createQueryBuilder().from('sep_iua_v2_catalogos','n').select('n.id_oficial','id').where('n.lote=:lote AND n.tipo=:tipo AND n.id_oficial=:idNivel',{...parametros,tipo:'NIVEL'}).getRawOne();
      if(!cp||!n)throw new ConflictException('El campus o nivel no pertenece al lote oficial');
      const vc=await m.createQueryBuilder().from('sep_iua_campus_vinculos','v').select('v.plantel_id','plantelId').where('v.lote=:lote AND v.fila_campus=:fila AND v.id_institucion=:institucion',parametros).getRawOne<{plantelId:number}>();
      const vn=await m.createQueryBuilder().from('sep_iua_nivel_vinculos','v').select('v.nivel_id','nivelId').where('v.lote=:lote AND v.fila_campus=:fila AND v.id_institucion=:institucion AND v.id_nivel=:idNivel',parametros).getRawOne<{nivelId:number}>();
      if((vc&&Number(vc.plantelId)!==dto.plantelId)||(vn&&Number(vn.nivelId)!==dto.nivelId))throw new ConflictException('Existe una conciliación diferente; no se reasigna automáticamente');
      if(!vc)await insertarIua(m,'sep_iua_campus_vinculos',[{lote:dto.lote,fila_campus:dto.filaCampus,id_institucion:'20401',plantel_id:dto.plantelId,evidencia:dto.evidencia.trim(),usuario_id:user.sub,fecha:new Date()}]);
      if(!vn)await insertarIua(m,'sep_iua_nivel_vinculos',[{lote:dto.lote,fila_campus:dto.filaCampus,id_institucion:'20401',id_nivel:dto.idNivel,nivel_id:dto.nivelId,usuario_id:user.sub,fecha:new Date()}]);
      if(!vc||!vn)await m.getRepository(BitacoraAcademica).insert({usuarioId:user.sub,plantelId:plantel.id,accion:'IUA_CONTEXTO_CONCILIADO',entidadId:nivel.id,detalle:'lote='+dto.lote+'; campus='+dto.filaCampus+'; nivel='+dto.idNivel+'; ref='+dto.evidencia.trim(),fecha:new Date()});
      return {plantelId:plantel.id,nivelId:nivel.id,yaConciliado:!!vc&&!!vn};
    });}catch(error){if(esConflictoUnico(error)||esConflictoTransaccional(error))throw new ConflictException('El vínculo ya existe o cambió al mismo tiempo; revisa la conciliación');throw error;}
  }
  async publicar(dto: PublicarIuaDto, user: JwtUser) {
    try {
      return await this.ds.transaction(async m => {
        const plantel = await m.getRepository(Plantel).findOne({ where: { id: dto.plantelId }, loadEagerRelations: false, lock: { mode: 'pessimistic_write' } });
        const nivel = await m.getRepository(NivelAcademico).findOneBy({ id: dto.nivelId, plantelId: dto.plantelId, activo: true });
        if (!plantel?.activo || !nivel) throw new ConflictException('Selecciona plantel y nivel activos compatibles');
        const filas = await m.createQueryBuilder().from('sep_iua_v2_programas','p')
          .innerJoin('sep_iua_v2_asignaturas','a','a.lote=p.lote AND a.id_institucion=p.id_institucion AND a.id_carrera=p.id_carrera AND a.id_asignatura=p.id_asignatura')
          .innerJoin('sep_iua_v2_carreras','c','c.lote=p.lote AND c.id_institucion=p.id_institucion AND c.id_carrera=p.id_carrera')
          .innerJoin('sep_iua_v2_rvoe','r','r.lote=p.lote AND r.no_rvoe=p.no_rvoe AND r.fecha_rvoe=p.fecha_rvoe')
          .innerJoin('sep_iua_v2_catalogos','n',"n.lote=p.lote AND n.tipo='NIVEL' AND n.id_oficial=c.id_nivel")
          .leftJoin('sep_iua_v2_campus','cp','cp.lote=p.lote AND cp.id_institucion=p.id_institucion AND cp.clave_campus=p.clave_campus')
          .select(['p.id_asignatura AS id_asignatura','a.clave_asignatura AS clave_asignatura','a.descripcion AS asignatura','c.descripcion AS carrera','c.id_nivel AS id_nivel','c.clave_carrera AS clave_carrera','p.clave_plan AS clave_plan','p.clave_campus AS clave_campus','cp.fila_origen AS fila_campus','cp.descripcion AS campus','n.descripcion AS nivel','p.no_rvoe AS no_rvoe','r.calif_maxima AS calif_maxima'])
          .where('p.lote=:lote AND p.id_institucion=:institucion AND p.id_carrera=:id',{lote:dto.lote,institucion:'20401',id:dto.idCarrera})
          .orderBy('p.id_asignatura','ASC').limit(1001).getRawMany<Programa>();
        const total = await m.createQueryBuilder().from('sep_iua_v2_programas','p').select('COUNT(*)','total').where('p.lote=:lote AND p.id_institucion=:institucion AND p.id_carrera=:id',{lote:dto.lote,institucion:'20401',id:dto.idCarrera}).getRawOne<{total:number|string}>();
        const primero = filas[0];
        if (!primero || filas.length > 1000 || filas.length !== Number(total?.total) || !primero.clave_campus || !primero.fila_campus || !primero.campus || !primero.clave_carrera) throw new ConflictException('Programa incompleto o campus/RVOE sin identificar; conserva la referencia sin publicar');
        if (filas.some(f=>f.clave_campus!==primero.clave_campus || f.clave_plan!==primero.clave_plan || f.no_rvoe!==primero.no_rvoe)) throw new ConflictException('El programa contiene contextos diferentes');
        const vinculo=await m.createQueryBuilder().from('sep_iua_campus_vinculos','c')
          .innerJoin('sep_iua_nivel_vinculos','n','n.lote=c.lote AND n.fila_campus=c.fila_campus AND n.id_institucion=c.id_institucion')
          .select('n.nivel_id','nivelId').where('c.lote=:lote AND c.fila_campus=:fila AND c.id_institucion=:institucion AND c.plantel_id=:plantel AND n.id_nivel=:idNivel AND n.nivel_id=:nivel',{lote:dto.lote,fila:primero.fila_campus,institucion:'20401',plantel:plantel.id,idNivel:primero.id_nivel,nivel:nivel.id}).getRawOne();
        if(!vinculo)throw new ConflictException('Concilia primero los identificadores del campus y nivel oficiales');
        if(Number(primero.calif_maxima)!==10)throw new ConflictException('El régimen de cuatro parciales vigente requiere escala máxima oficial de 10; revisa el plan antes de publicar');
        if (dto.evidencia.trim().length < 8) throw new ConflictException('Indica evidencia de autorización');
        const clave = 'IUA-' + dto.idCarrera;
        const repo = m.getRepository(CarreraPlan);
        const candidato = dto.carreraExistenteId ? await repo.findOneBy({id:dto.carreraExistenteId,plantelId:plantel.id,nivelId:nivel.id,activo:true}) : null;
        if(candidato && candidato.versionPlan!==primero.clave_plan)throw new ConflictException('La versión operativa debe corresponder a la versión oficial');
        if(dto.carreraExistenteId && !candidato)throw new ConflictException('El plan existente debe pertenecer al plantel y al nivel conciliados');
        const previo = candidato ?? await repo.findOneBy({plantelId:plantel.id,nivelId:nivel.id,clave,versionPlan:primero.clave_plan});
        if (previo) {
          const publicado = await m.createQueryBuilder().from('sep_iua_publicaciones','p').select('p.carrera_id','id').where('p.carrera_id=:id AND p.lote=:lote AND p.id_carrera=:oficial',{id:previo.id,lote:dto.lote,oficial:dto.idCarrera}).getRawOne();
          if (publicado) return { carreraId: previo.id, materias: filas.length, yaPublicado: true };
          if (!candidato || await m.createQueryBuilder().from('sep_iua_publicaciones','p').select('p.carrera_id','id').where('p.carrera_id=:id',{id:previo.id}).getRawOne()) throw new ConflictException('El plan ya existe o está vinculado a otra publicación');
        }
        if (!candidato && await repo.findOneBy({plantelId:plantel.id,nivelId:nivel.id,nombre:primero.carrera,versionPlan:primero.clave_plan})) throw new ConflictException('Existe una carrera/plan equivalente; concilia sin duplicar');
        if (primero.carrera.length>120 || filas.some(f=>f.asignatura.length>120 || ('IUA-'+dto.idCarrera+'-'+f.id_asignatura).length>20)) throw new ConflictException('Una descripción o clave excede el límite del catálogo operativo');
        const materias = m.getRepository(Materia);
        const claves = filas.map(f=>'IUA-'+dto.idCarrera+'-'+f.id_asignatura);
        const pares=dto.correspondencias ?? [];
        const porAsignatura=new Map(pares.map(p=>[p.idAsignatura,p.materiaId]));
        const existentes=await materias.findBy({id:In(pares.map(p=>p.materiaId)),activo:true});
        if(porAsignatura.size!==pares.length || existentes.length!==pares.length || pares.some(p=>!filas.some(f=>f.id_asignatura===p.idAsignatura)))throw new ConflictException('Revisa las correspondencias únicas entre asignaturas oficiales y materias activas');
        const faltantes=filas.map((fila,i)=>({fila,clave:claves[i]})).filter(({fila})=>!porAsignatura.has(fila.id_asignatura));
        if(await materias.countBy({clave:In(faltantes.map(f=>f.clave))})) throw new ConflictException('Vincula explícitamente las materias que ya existen');
        const carrera = candidato ?? await repo.save(repo.create({plantelId:plantel.id,nivelId:nivel.id,clave,nombre:primero.carrera,versionPlan:primero.clave_plan,activo:true}));
        const nuevas = await materias.save(faltantes.map(({fila,clave})=>materias.create({clave,nombre:fila.asignatura,activo:true,creditos:0,tipo:null})),{chunk:100});
        nuevas.forEach((materia,i)=>porAsignatura.set(faltantes[i].fila.id_asignatura,materia.id));
        await insertarIua(m,'sep_iua_publicaciones',[{carrera_id:carrera.id,lote:dto.lote,id_institucion:'20401',id_carrera:dto.idCarrera,fila_campus:primero.fila_campus,no_rvoe:primero.no_rvoe,evidencia:dto.evidencia.trim(),usuario_id:user.sub,fecha:new Date()}]);
        await insertarIua(m,'sep_iua_malla',filas.map(f=>({carrera_id:carrera.id,materia_id:porAsignatura.get(f.id_asignatura)!,id_asignatura:f.id_asignatura,clave_oficial:f.clave_asignatura})));
        await m.getRepository(BitacoraAcademica).insert({usuarioId:user.sub,plantelId:plantel.id,accion:'IUA_PROGRAMA_PUBLICADO',entidadId:carrera.id,detalle:'lote='+dto.lote+'; carrera='+dto.idCarrera+'; materias='+filas.length,fecha:new Date()});
        return { carreraId:carrera.id, materias:filas.length, yaPublicado:false };
      });
    } catch(error) {
      if(esConflictoUnico(error)||esConflictoTransaccional(error)) throw new ConflictException('La publicación cambió; vuelve a consultar y concilia');
      throw error;
    }
  }
}
