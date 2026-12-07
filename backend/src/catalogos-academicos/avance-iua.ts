import { ConflictException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { historialEgreso, HistorialEgreso, materiaCursada } from '../titulacion/historial-egreso';
import type { PerfilSep } from '../titulacion/xml-egreso';
import { acreditaIua, ReglaIua, reglaIua, resultadoIuaValido } from './regla-iua';

export interface MateriaPlanIua { materia_id:number; id_asignatura:number; clave_oficial:string; clave:string; nombre:string; }
export async function mallaIua(m:EntityManager,carreraId:number){
  return m.createQueryBuilder().from('sep_iua_malla','v')
    .innerJoin('materias','ma','ma.id=v.materia_id')
    .select(['v.materia_id AS materia_id','v.id_asignatura AS id_asignatura','v.clave_oficial AS clave_oficial','ma.clave AS clave','ma.nombre AS nombre'])
    .where('v.carrera_id=:carreraId',{carreraId}).orderBy('v.id_asignatura','ASC').limit(1001).getRawMany<MateriaPlanIua>();
}
export type EstadoAvanceIua='ACREDITADA'|'NO_ACREDITADA'|'NO_CURSADA'|'PENDIENTE'|'POR_CONCILIAR';
export function proyectarAvanceIua(malla:MateriaPlanIua[],historial:HistorialEgreso,carreraId:number,regla:ReglaIua){
  const intentosPorClave=new Map<string,HistorialEgreso['materias']>();
  for(const f of historial.materias){
    if(f.carreraPlanId!==carreraId||!materiaCursada(f))continue;
    const filas=intentosPorClave.get(f.materia)??[];filas.push(f);intentosPorClave.set(f.materia,filas);
  }
  return malla.map(materia=>{
    const intentos=intentosPorClave.get(materia.clave)??[];
    const definitivos=intentos.filter(f=>f.publicada&&f.resultado!==null&&(f.intento===0||f.estado==='FINALIZADA'));
    const aprobados=definitivos.filter(f=>acreditaIua(regla,f.resultado,f.escala));
    const inconsistente=definitivos.some(f=>!resultadoIuaValido(regla,f.resultado,f.escala));
    const pendiente=intentos.some(f=>!definitivos.includes(f));
    const estado:EstadoAvanceIua=inconsistente||aprobados.length>1?'POR_CONCILIAR':pendiente?'PENDIENTE':aprobados.length===1?'ACREDITADA':definitivos.length?'NO_ACREDITADA':'NO_CURSADA';
    return {...materia,estado,intentos:intentos.length,resultado:aprobados.length===1?aprobados[0].resultado:null};
  });
}
export async function avanceIua(m:EntityManager,alumnoId:number,carreraId:number,historial?:HistorialEgreso){
  const regla=await reglaIua(m,carreraId);if(!regla)return null;
  const malla=await mallaIua(m,carreraId);
  if(!malla.length||malla.length>1000)throw new ConflictException('El plan publicado no tiene una malla curricular íntegra');
  const h=historial??await historialEgreso(m,alumnoId);
  const datos=proyectarAvanceIua(malla,h,carreraId,regla);
  const acreditadas=datos.filter(f=>f.estado==='ACREDITADA').length;
  return {regla,total:datos.length,acreditadas,datos,completo:acreditadas===datos.length};
}
export function validarPerfilIua(regla:ReglaIua,malla:MateriaPlanIua[],perfil:PerfilSep){
  const mc=perfil.mec.Carrera,rv=perfil.mec.Rvoe,ipes=perfil.mec.Ipes;
  if(!mc||!rv||!ipes||rv.numero!==regla.no_rvoe||rv.fechaExpedicion?.slice(0,10)!==regla.fecha_rvoe||
    ipes.idNombreInstitucion!==regla.id_institucion||ipes.idCampus!==regla.clave_campus||
    mc.idCarrera!==String(regla.id_carrera)||mc.clavePlan!==regla.clave_plan||mc.idNivelEstudios!==regla.id_nivel||
    Number(mc.calificacionMinima)!==regla.minima||Number(mc.calificacionMaxima)!==regla.maxima||Number(mc.calificacionMinimaAprobatoria)!==regla.aprobatoria||
    perfil.carrera.numeroRvoe!==regla.no_rvoe||perfil.carrera.cveCarrera!==regla.clave_carrera)
      throw new ConflictException('El perfil SEP autorizado no coincide con campus, programa, RVOE o escala de la referencia publicada');
  const defs=perfil.asignaturas??[],porClave=new Map(defs.map(d=>[d.clave,d]));
  if(defs.length!==malla.length||porClave.size!==malla.length||malla.some(f=>{
    const d=porClave.get(f.clave);return !d||d.idAsignatura!==String(f.id_asignatura)||!d.idTipoAsignatura?.trim()||!d.creditos?.trim()||!Number.isFinite(Number(d.creditos))||Number(d.creditos)<0;
  }))throw new ConflictException('El perfil SEP debe conciliar todas las asignaturas, tipo y créditos autorizados del plan publicado');
}
