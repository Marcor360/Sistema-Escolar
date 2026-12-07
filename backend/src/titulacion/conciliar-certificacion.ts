import { ConflictException } from '@nestjs/common';
import type { CertificacionPlan } from '../entities';
import type { PerfilSep } from './xml-egreso';

/** La configuración operativa nunca sustituye al catálogo del perfil de firma autorizado. */
export function conciliarCertificacion(
  configuracion: Pick<CertificacionPlan,'decimalesPromedio'|'asignaturas'>,
  perfil: Pick<PerfilSep,'decimalesPromedio'|'asignaturas'>,
) {
  const oficiales=perfil.asignaturas??[],recibidas=configuracion.asignaturas;
  const mapa=new Map(recibidas.map(a=>[a.clave,a]));
  if(configuracion.decimalesPromedio!==perfil.decimalesPromedio||
    oficiales.length!==recibidas.length||mapa.size!==recibidas.length||
    new Set(oficiales.map(a=>a.clave)).size!==oficiales.length||
    oficiales.some(a=>{
      const b=mapa.get(a.clave);
      return !b||b.idAsignatura!==a.idAsignatura||b.idTipoAsignatura!==a.idTipoAsignatura||
        !a.creditos?.trim()||!b.creditos?.trim()||!Number.isFinite(Number(a.creditos))||!Number.isFinite(Number(b.creditos))||
        Number(a.creditos)<0||Number(a.creditos)!==Number(b.creditos);
    }))throw new ConflictException('La configuración académica no coincide con el perfil de certificación autorizado. Concilia el catálogo sin sustituir permisos ni datos de firma.');
}
