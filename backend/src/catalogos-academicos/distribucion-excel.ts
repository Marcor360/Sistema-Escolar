import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import * as ExcelJS from 'exceljs';
import { limitarZip } from '../importaciones/lectura';
import { DistribucionDto } from './distribucion.dto';

const cabeceraPlan=['carreraId','revision','duracion','modalidad','periodicidad','fuente'];
const cabeceraMaterias=['materiaId','clave','nombre','periodo','tipo','creditos','horas','requisitos'];
type CatalogoMateria={id:number;clave:string;nombre:string};
type PlanActual=Pick<DistribucionDto,'revision'|'duracion'|'modalidad'|'periodicidad'|'fuente'|'materias'>;
export async function plantillaDistribucion(id:number,plan:PlanActual|null,catalogo:CatalogoMateria[]){
  const libro=new ExcelJS.Workbook();
  const hoja=libro.addWorksheet('Plan');
  hoja.addRow(cabeceraPlan);
  hoja.addRow([id,plan?.revision??0,plan?.duracion??'',plan?.modalidad??'',plan?.periodicidad??'',plan?.fuente??'']);
  const materias=libro.addWorksheet('Materias');
  materias.addRow(cabeceraMaterias);
  const mapa=new Map((plan?.materias??[]).map(m=>[m.materiaId,m]));
  for(const c of catalogo){
    const m=mapa.get(c.id);
    materias.addRow([c.id,c.clave,c.nombre,m?.periodo??'',m?.tipo??'',m?.creditos??'',m?.horas??'',m?.requisitos.join(',')??'']);
  }
  for(const s of [hoja,materias]){
    s.views=[{state:'frozen',ySplit:1}];s.getRow(1).font={bold:true};
    s.columns.forEach(c=>{c.width=24;});
  }
  materias.getColumn(2).numFmt='@';materias.getColumn(3).width=44;
  materias.getColumn(8).numFmt='@';
  return Buffer.from(await libro.xlsx.writeBuffer());
}
function texto(c:ExcelJS.Cell,max:number):string{
  const v=c.value;
  if(v===null||v===undefined)return '';
  if(typeof v!=='string'&&typeof v!=='number')throw new BadRequestException('No se admiten fórmulas ni celdas especiales');
  const s=String(v).trim();
  if(s.length>max)throw new BadRequestException('Longitud de celda excedida');
  return s;
}
function numero(c:ExcelJS.Cell,entero=false):number{
  const s=texto(c,40);
  if(!s||!/^\d+(\.\d+)?$/.test(s))throw new BadRequestException('Indica un número explícito; no se aceptan celdas vacías');
  const n=Number(s);
  if(!Number.isFinite(n)||n<0||(entero&&!Number.isSafeInteger(n)))throw new BadRequestException('Número inválido');
  return n;
}
function verificarHoja(h:ExcelJS.Worksheet|undefined,encabezados:string[],max:number){
  if(!h||h.rowCount>max||h.columnCount>encabezados.length||encabezados.some((v,i)=>texto(h.getRow(1).getCell(i+1),40)!==v))
    throw new BadRequestException('Utiliza las hojas y encabezados de la plantilla descargada');
  return h;
}
export async function leerDistribucion(buffer:Buffer,nombre:string,id:number){
  if(!/\.xlsx$/i.test(nombre)||!buffer.length||buffer.length>5*1024*1024)throw new BadRequestException('Adjunta un XLSX de hasta 5 MB');
  limitarZip(buffer);
  const libro=new ExcelJS.Workbook();
  try{await libro.xlsx.load(buffer as unknown as Parameters<typeof libro.xlsx.load>[0]);}catch{throw new BadRequestException('XLSX inválido');}
  if(libro.worksheets.length!==2)throw new BadRequestException('La plantilla debe tener exactamente dos hojas');
  const p=verificarHoja(libro.getWorksheet('Plan'),cabeceraPlan,2).getRow(2);
  const carreraId=numero(p.getCell(1),true);
  if(carreraId!==id)throw new BadRequestException('Este archivo pertenece a otra carrera o plan');
  const hoja=verificarHoja(libro.getWorksheet('Materias'),cabeceraMaterias,1001);
  const filas:DistribucionDto['materias']=[],referencias:{materiaId:number;clave:string;fila:number}[]=[];
  const errores:string[]=[];
  for(let i=2;i<=hoja.rowCount;i++){
    const r=hoja.getRow(i);
    if(cabeceraMaterias.every((_,j)=>r.getCell(j+1).value===null||r.getCell(j+1).value===''))continue;
    try{
      const materiaId=numero(r.getCell(1),true),clave=texto(r.getCell(2),20),tipo=texto(r.getCell(5),20);
      texto(r.getCell(3),120);
      if(!clave||!['OBLIGATORIA','OPTATIVA'].includes(tipo))throw new BadRequestException('Indica clave y tipo de materia válidos');
      const req=texto(r.getCell(8),4000);
      if(req&&!/^\d+(\s*,\s*\d+)*$/.test(req))throw new BadRequestException('Requisitos: IDs separados por comas');
      const requisitos=req?req.split(',').map(v=>Number(v.trim())):[];
      if(requisitos.some(n=>!Number.isSafeInteger(n)||n<1))throw new BadRequestException('ID de requisito inválido');
      filas.push({materiaId,periodo:numero(r.getCell(4),true),tipo:tipo as 'OBLIGATORIA'|'OPTATIVA',creditos:numero(r.getCell(6)),horas:numero(r.getCell(7)),requisitos});
      referencias.push({materiaId,clave,fila:i});
    }catch(e){if(errores.length<100)errores.push('Materias fila '+i+': '+(e instanceof Error?e.message:'Registro inválido'));}
  }
  if(errores.length)throw new BadRequestException(errores);
  if(!filas.length)throw new BadRequestException('Incluye al menos una materia');
  const dto=plainToInstance(DistribucionDto,{revision:numero(p.getCell(2),true),duracion:numero(p.getCell(3),true),modalidad:texto(p.getCell(4),80),periodicidad:texto(p.getCell(5),20),fuente:texto(p.getCell(6),300),materias:filas});
  if((await validate(dto,{whitelist:true,forbidNonWhitelisted:true})).length)throw new BadRequestException('Revisa los datos obligatorios del plan, los periodos y las materias');
  return {dto,referencias};
}
