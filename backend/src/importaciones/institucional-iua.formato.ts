import { BadRequestException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { limitarZip } from './lectura';

type Valor = string | number | null;
export type FilaIua = Record<string, Valor>;
type Campo = { nombre: string; tipo: 'texto'|'entero'|'decimal'|'fecha'|'bit'; max?: number; opcional?: boolean };
const texto = (nombre:string,max=4000,opcional=false):Campo=>({nombre,tipo:'texto',max,opcional});
const entero = (nombre:string):Campo=>({nombre,tipo:'entero'});
const decimal = (nombre:string):Campo=>({nombre,tipo:'decimal'});
const fecha = (nombre:string):Campo=>({nombre,tipo:'fecha'});
const bit = (nombre:string):Campo=>({nombre,tipo:'bit'});
const inst=texto('id_institucion',20), carrera=entero('id_carrera'), asignatura=entero('id_asignatura'), origen=entero('fila_origen'), rvoe=texto('no_rvoe',40);
export const FORMATO_IUA = {
  instituciones: [origen,inst,texto('descripcion',300,true)],
  catalogos: [texto('tipo',30),texto('id_oficial',20),texto('descripcion',300),texto('abreviatura',30,true),texto('nota',4000,true),texto('hoja_origen',50),origen],
  instrucciones: [origen,entero('numero'),texto('campo',100),texto('obligatorio',10),texto('descripcion'),texto('hojas')],
  notas_layout: [texto('hoja_origen',50),texto('celda_origen',12),texto('texto')],
  campus: [origen,inst,texto('clave_campus',20,true),texto('descripcion',150)],
  carreras: [origen,inst,texto('id_nivel',20),carrera,texto('clave_carrera',20,true),texto('descripcion',150)],
  asignaturas: [origen,inst,carrera,asignatura,texto('clave_asignatura',40),texto('descripcion',300),texto('nota_origen',4000,true)],
  rvoe: [origen,rvoe,fecha('fecha_rvoe'),texto('fecha_origen',30),decimal('calif_minima'),decimal('calif_maxima'),decimal('minima_aprobatoria')],
  programas: [origen,inst,texto('clave_campus',20,true),asignatura,carrera,rvoe,fecha('fecha_rvoe'),texto('fecha_origen',30),texto('clave_plan',40),bit('responsable_informado')],
  oferta_propuesta: [entero('fila_campus_destino'),inst,entero('id_carrera_origen'),texto('rvoe_referencia',40),texto('clave_plan_referencia',40),texto('estado',30)],
};
export type TablaIua = keyof typeof FORMATO_IUA;
export type DatosIua = Record<TablaIua,FilaIua[]>;
const tablas = Object.keys(FORMATO_IUA) as TablaIua[];
const claves:Record<TablaIua,string[]> = {
  instituciones:['id_institucion'],catalogos:['tipo','id_oficial'],instrucciones:['fila_origen'],notas_layout:['hoja_origen','celda_origen'],campus:['fila_origen'],
  carreras:['id_institucion','id_carrera'],asignaturas:['id_institucion','id_carrera','id_asignatura'],rvoe:['no_rvoe'],programas:['id_institucion','id_carrera','id_asignatura'],oferta_propuesta:['fila_campus_destino','id_institucion','id_carrera_origen'],
};
const llave=(f:FilaIua,cols:string[])=>JSON.stringify(cols.map(c=>f[c]));
function convertir(v:ExcelJS.CellValue,c:Campo):Valor {
  if(v===null||v===undefined||v==='') {if(c.opcional)return null;throw new Error('es obligatorio');}
  if(c.tipo==='texto') {
    if(typeof v!=='string'||!v.trim()||v.length>(c.max??4000)||Array.from(v).some(c=>{const n=c.charCodeAt(0);return n<32&&n!==9&&n!==10&&n!==13;}))throw new Error('debe ser texto válido; conserva ceros iniciales');
    return v;
  }
  if(c.tipo==='fecha') {
    const s=v instanceof Date && Number.isFinite(v.getTime())?v.toISOString().slice(0,10):v;
    if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s||s<'1000-01-01')throw new Error('fecha AAAA-MM-DD inválida');
    return s;
  }
  if(typeof v!=='number'&&typeof v!=='string')throw new Error('debe ser numérico sin fórmula');
  const s=String(v), n=Number(s);
  if(c.tipo==='bit'&&/^[01]$/.test(s))return n;
  if(c.tipo==='entero'&&/^\d+$/.test(s)&&Number.isInteger(n)&&n>=1&&n<=2147483647)return n;
  if(c.tipo==='decimal'&&/^\d+(\.\d)?$/.test(s)&&n>=0&&n<=100)return n;
  throw new Error('valor numérico fuera del formato permitido');
}
export function plantillaIua() {
  const libro=new ExcelJS.Workbook();
  for(const t of tablas) {
    const hoja=libro.addWorksheet(t,{views:[{state:'frozen',ySplit:1}]});
    hoja.addRow(FORMATO_IUA[t].map(c=>c.nombre));
    FORMATO_IUA[t].forEach((c,i)=>{
      const col=hoja.getColumn(i+1);col.width=Math.max(18,Math.min(42,c.nombre.length+12));if(c.tipo==='texto'||c.tipo==='fecha')col.numFmt='@';
      const celda=hoja.getRow(1).getCell(i+1);celda.font={bold:true,color:{argb:'FFFFFFFF'}};celda.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF14343B'}};
      celda.note=(c.opcional?'Opcional':'Obligatorio')+' · '+c.tipo+' · No fórmulas; sin CURP.';
    });
  }
  return libro;
}
export async function leerInstitucionalIua(buffer:Buffer,nombre:string):Promise<DatosIua>{
  if(!/\.xlsx$/i.test(nombre)||!buffer.length||buffer.length>5*1024*1024)throw new BadRequestException('Adjunta XLSX de hasta 5 MB');
  limitarZip(buffer);
  const libro=new ExcelJS.Workbook();
  try {await libro.xlsx.load(buffer as unknown as Parameters<typeof libro.xlsx.load>[0]);} catch {throw new BadRequestException('XLSX inválido');}
  if(libro.worksheets.length!==tablas.length||libro.worksheets.some(s=>!tablas.includes(s.name as TablaIua)))throw new BadRequestException('El archivo debe contener exactamente las diez hojas de la plantilla institucional');
  const datos=Object.fromEntries(tablas.map(t=>[t,[]])) as unknown as DatosIua;
  const errores:string[]=[];
  let total=0;
  for(const t of tablas){
    const h=libro.getWorksheet(t)!;const campos=FORMATO_IUA[t];
    if(h.rowCount>5001||h.columnCount!==campos.length||campos.some((c,i)=>h.getRow(1).getCell(i+1).value!==c.nombre))throw new BadRequestException('Encabezados o dimensiones incorrectos en '+t);
    const vistos=new Set<string>();
    for(let i=2;i<=h.rowCount;i++){
      const row=h.getRow(i);if(campos.every((_,j)=>row.getCell(j+1).value===null||row.getCell(j+1).value===''))continue;
      if(++total>15000)throw new BadRequestException('Máximo 15000 registros por lote');
      const f:FilaIua={};let valida=true;
      for(let j=0;j<campos.length;j++)try{const c=campos[j];f[c.nombre]=convertir(row.getCell(j+1).value,c);}catch(e){valida=false;if(errores.length<100)errores.push(t+' fila '+i+' · '+campos[j].nombre+': '+(e instanceof Error?e.message:'inválido'));}
      if(!valida)continue;
      const k=llave(f,claves[t]);if(vistos.has(k)){if(errores.length<100)errores.push(t+' fila '+i+': identificador duplicado');continue;}vistos.add(k);datos[t].push(f);
    }
  }
  if(errores.length)throw new BadRequestException(errores);
  validarRelacionesIua(datos);
  return datos;
}
export function validarRelacionesIua(d:DatosIua){
  const errores:string[]=[];
  const index=(t:TablaIua,cols:string[]=claves[t])=>new Map(d[t].map(f=>[llave(f,cols),f]));
  const instituciones=index('instituciones'),niveles=new Set(d.catalogos.filter(f=>f.tipo==='NIVEL').map(f=>f.id_oficial)),carreras=index('carreras'),asignaturas=index('asignaturas'),rvoes=index('rvoe');
  const campus=index('campus',['id_institucion','clave_campus']),campusFila=index('campus');
  const fallo=(t:string,f:FilaIua,m:string)=>{if(errores.length<100)errores.push(t+' fila origen '+String(f.fila_origen??f.fila_campus_destino??'?')+': '+m);};
  if(!d.campus.length||!d.carreras.length||!d.asignaturas.length||!d.rvoe.length||!d.programas.length||!d.instituciones.length||!d.catalogos.length)throw new BadRequestException('Faltan catálogos académicos obligatorios');
  if(campus.size!==d.campus.length)throw new BadRequestException('Campus duplicado para la institución');
  for(const f of d.campus)if(!instituciones.has(llave(f,['id_institucion'])))fallo('campus',f,'institución inexistente');
  for(const f of d.carreras)if(f.id_institucion!=='20401'||!instituciones.has(llave(f,['id_institucion']))||!niveles.has(f.id_nivel))fallo('carreras',f,'institución IUA o nivel inexistente');
  for(const f of d.asignaturas)if(!carreras.has(llave(f,claves.carreras)))fallo('asignaturas',f,'carrera inexistente');
  for(const f of d.rvoe)if(Number(f.calif_minima)>Number(f.minima_aprobatoria)||Number(f.minima_aprobatoria)>Number(f.calif_maxima)||Number(f.calif_maxima)<=0)fallo('rvoe',f,'escala incoherente');
  const programas=index('programas'),planes=new Map<string,string>();
  for(const f of d.programas){
    const r=rvoes.get(llave(f,claves.rvoe)),k=llave(f,claves.carreras),plan=llave(f,['clave_campus','no_rvoe','fecha_rvoe','clave_plan']);
    if(!asignaturas.has(llave(f,claves.asignaturas))||!r||r.fecha_rvoe!==f.fecha_rvoe||(f.clave_campus!==null&&!campus.has(llave(f,['id_institucion','clave_campus']))))fallo('programas',f,'asignatura, campus o RVOE/fecha no coincide');
    if(planes.has(k)&&planes.get(k)!==plan)fallo('programas',f,'contexto inconsistente para la carrera');planes.set(k,plan);
  }
  for(const f of d.asignaturas)if(!programas.has(llave(f,claves.programas)))fallo('asignaturas',f,'sin programa de estudio');
  for(const f of d.carreras)if(!planes.has(llave(f,claves.carreras)))fallo('carreras',f,'sin asignaturas de programa');
  for(const f of d.oferta_propuesta){
    const cp=campusFila.get(JSON.stringify([f.fila_campus_destino]));
    const origen=d.programas.find(p=>p.id_institucion===f.id_institucion&&p.id_carrera===f.id_carrera_origen&&p.no_rvoe===f.rvoe_referencia&&p.clave_plan===f.clave_plan_referencia&&p.clave_campus!==null);
    if(f.estado!=='PENDIENTE_VALIDACION'||!cp||cp.id_institucion!==f.id_institucion||!origen||cp.clave_campus===origen.clave_campus)fallo('oferta_propuesta',f,'destino u origen inválido; solo referencia pendiente');
  }
  if(errores.length)throw new BadRequestException(errores);
}
export function resumenIua(d:DatosIua){
  const conteos=Object.fromEntries(tablas.map(t=>[t,d[t].length]));
  const propuestas=d.oferta_propuesta.reduce((n,o)=>n+d.programas.filter(p=>p.id_institucion===o.id_institucion&&p.id_carrera===o.id_carrera_origen&&p.no_rvoe===o.rvoe_referencia&&p.clave_plan===o.clave_plan_referencia).length,0);
  return {conteos,total:Object.values(conteos).reduce((n,c)=>n+c,0),relacionesPropuestas:propuestas,programasSinCampus:d.programas.filter(f=>f.clave_campus===null).length};
}
