import { ConflictException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Grupo, MateriaContexto } from '../entities';
import { escalaDe, ClaseEvaluacion } from '../common/regimen-evaluacion';

export interface ReglaIua {
  lote:string; no_rvoe:string; fecha_rvoe:string; minima:number; maxima:number; aprobatoria:number;
  id_institucion:string; id_carrera:number; id_nivel:string; clave_carrera:string; clave_campus:string; clave_plan:string;
}
export async function reglaIua(m:EntityManager,carreraId:number|null|undefined):Promise<ReglaIua|null>{
  if(!carreraId)return null;
  const r=await m.createQueryBuilder().from('sep_iua_publicaciones','pub')
    .innerJoin('sep_iua_v2_rvoe','r','r.lote=pub.lote AND r.no_rvoe=pub.no_rvoe')
    .innerJoin('sep_iua_v2_carreras','c','c.lote=pub.lote AND c.id_institucion=pub.id_institucion AND c.id_carrera=pub.id_carrera')
    .innerJoin('sep_iua_v2_campus','cp','cp.lote=pub.lote AND cp.fila_origen=pub.fila_campus AND cp.id_institucion=pub.id_institucion')
    .innerJoin('carreras_planes','plan','plan.id=pub.carrera_id')
    .select(['pub.lote AS lote','pub.no_rvoe AS no_rvoe','r.fecha_rvoe AS fecha_rvoe','r.calif_minima AS minima','r.calif_maxima AS maxima','r.minima_aprobatoria AS aprobatoria','pub.id_institucion AS id_institucion','pub.id_carrera AS id_carrera','c.id_nivel AS id_nivel','c.clave_carrera AS clave_carrera','cp.clave_campus AS clave_campus','plan.version_plan AS clave_plan'])
    .where('pub.carrera_id=:carreraId',{carreraId}).getRawOne<Omit<ReglaIua,'fecha_rvoe'> & {fecha_rvoe:string|Date}>();
  if(!r)return null;
  return {...r,fecha_rvoe:r.fecha_rvoe instanceof Date?r.fecha_rvoe.toISOString().slice(0,10):String(r.fecha_rvoe).slice(0,10),minima:Number(r.minima),maxima:Number(r.maxima),aprobatoria:Number(r.aprobatoria)};
}
export function resultadoIuaValido(regla:ReglaIua,resultado:number|null,escala:number):boolean {
  return resultado!==null&&Number.isFinite(resultado)&&escala===regla.maxima&&resultado>=regla.minima&&resultado<=regla.maxima;
}
export function acreditaIua(regla:ReglaIua,resultado:number|null,escala:number):boolean {
  return resultadoIuaValido(regla,resultado,escala)&&resultado!==null&&resultado>=regla.aprobatoria;
}
export function validarNotaFinalIua(regla:ReglaIua|null,clase:ClaseEvaluacion,nota:number){
  if(regla&&!resultadoIuaValido(regla,nota,escalaDe(clase)))throw new ConflictException('La calificación final debe estar en la escala oficial '+regla.minima+' a '+regla.maxima+' del RVOE '+regla.no_rvoe+'. No se ajusta automáticamente.');
}
export async function exigirMateriaPeriodoIua(m:EntityManager,grupo:Pick<Grupo,'carreraId'|'periodoAcademicoId'>,materiaId:number){
  if(!await reglaIua(m,grupo.carreraId))return;
  if(!grupo.periodoAcademicoId)throw new ConflictException('El programa publicado requiere periodo académico');
  const vinculo=await m.getRepository(MateriaContexto).findOne({where:{materiaId,periodoAcademicoId:grupo.periodoAcademicoId,activo:true},lock:{mode:'pessimistic_write'}});
  if(!vinculo)throw new ConflictException('Vincula la materia al periodo autorizado antes de asignarla al grupo');
}
/** Las altas flexibles conservan grupos vacíos; una clase existente no puede estar fuera del plan/periodo. */
export async function exigirGrupoCurricularIua(m:EntityManager,grupo:Pick<Grupo,'id'|'carreraId'|'periodoAcademicoId'>){
  if(!await reglaIua(m,grupo.carreraId))return;
  const incompatibles=await m.createQueryBuilder().from('grupo_materias','gm')
    .leftJoin('sep_iua_malla','v','v.carrera_id=:carrera AND v.materia_id=gm.materia_id',{carrera:grupo.carreraId})
    .leftJoin('materia_contextos','mc','mc.periodo_academico_id=:periodo AND mc.materia_id=gm.materia_id AND mc.activo=:activo',{periodo:grupo.periodoAcademicoId,activo:true})
    .select('COUNT(*)','total').where('gm.grupo_id=:id AND (v.materia_id IS NULL OR mc.materia_id IS NULL)',{id:grupo.id}).getRawOne<{total:number|string}>();
  if(Number(incompatibles?.total??0)>0)throw new ConflictException('El grupo contiene materias sin vínculo curricular autorizado; concilia antes de inscribir');
}
