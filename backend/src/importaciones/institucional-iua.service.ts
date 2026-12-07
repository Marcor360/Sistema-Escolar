import { insertarIua } from '../catalogos-academicos/escritura-iua';
import { BitacoraAcademica } from '../entities';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { DataSource } from 'typeorm';
import { JwtUser } from '../common/current-user.decorator';
import { FORMATO_IUA, TablaIua, leerInstitucionalIua, resumenIua } from './institucional-iua.formato';
import { esConflictoTransaccional, esConflictoUnico } from '../academico/conflictos';
@Injectable()
export class InstitucionalIuaService{
  constructor(private readonly ds:DataSource,private readonly config:ConfigService){}
  private firma(lote:string,actor:number,vence:number){return createHmac('sha256',this.config.getOrThrow<string>('JWT_SECRET')).update('iua-preview-v1:'+lote+':'+actor+':'+vence).digest('hex');}
  async preview(buffer:Buffer,nombre:string,user:JwtUser){
    const datos=await leerInstitucionalIua(buffer,nombre),lote=createHash('sha256').update(buffer).digest('hex'),vence=Date.now()+15*60_000;
    return {...resumenIua(datos),lote,vence,token:this.firma(lote,user.sub,vence)};
  }
  async confirmar(buffer:Buffer,nombre:string,lote:string,vence:string,token:string,confirmado:string,user:JwtUser){
    const limite=Number(vence),hash=createHash('sha256').update(buffer).digest('hex');
    if(confirmado!=='true'||!/^[a-f0-9]{64}$/.test(lote)||hash!==lote||!/^[a-f0-9]{64}$/.test(token)||!Number.isSafeInteger(limite)||limite<Date.now()||limite>Date.now()+15*60_000||!timingSafeEqual(Buffer.from(token,'hex'),Buffer.from(this.firma(lote,user.sub,limite),'hex')))throw new BadRequestException('Previsualiza nuevamente el mismo archivo y confirma la carga');
    const datos=await leerInstitucionalIua(buffer,nombre);
    const resumen=resumenIua(datos),tablas=Object.keys(FORMATO_IUA) as TablaIua[];
    try{
      return await this.ds.transaction(async m=>{
        const existe=await m.createQueryBuilder().from('sep_iua_v2_lotes','l').select('l.lote','lote').where('l.lote=:lote',{lote}).getRawOne();
        if(!existe){
          await insertarIua(m,'sep_iua_v2_lotes',[{lote,archivo:nombre.replace(/^.*[\\/]/,'').slice(0,255),fecha_carga:new Date()}]);
          for(const t of tablas)await insertarIua(m,`sep_iua_v2_${t}`,datos[t].map(f=>({...f,lote})));
        }
        for(const t of tablas){
          const conteo=await m.createQueryBuilder().from('sep_iua_v2_'+t,'r').select('COUNT(*)','total').where('r.lote=:lote',{lote}).getRawOne<{total:string|number}>();
          if(Number(conteo?.total)!==datos[t].length)throw new ConflictException('El lote existente no coincide con los conteos del archivo; concilia antes de cargar');
        }
        await m.getRepository(BitacoraAcademica).insert({usuarioId:user.sub,plantelId:null,accion:existe?'IUA_LOTE_VERIFICADO':'IUA_LOTE_IMPORTADO',entidadId:0,detalle:JSON.stringify({lote,filas:Object.fromEntries(tablas.map(t=>[t,datos[t].length]))}),fecha:new Date()});
        return {...resumen,lote,yaCargado:!!existe};
      });
    }catch(e){if(esConflictoUnico(e)||esConflictoTransaccional(e))throw new ConflictException('El lote cambió al mismo tiempo; vuelve a previsualizar');throw e;}
  }
}
