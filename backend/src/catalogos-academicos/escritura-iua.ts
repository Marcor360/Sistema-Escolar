import { EntityManager } from 'typeorm';

const columnas = {
  sep_iua_v2_lotes: ['lote','archivo','fecha_carga'],
  sep_iua_v2_instituciones: ['lote','fila_origen','id_institucion','descripcion'],
  sep_iua_v2_catalogos: ['lote','tipo','id_oficial','descripcion','abreviatura','nota','hoja_origen','fila_origen'],
  sep_iua_v2_instrucciones: ['lote','fila_origen','numero','campo','obligatorio','descripcion','hojas'],
  sep_iua_v2_notas_layout: ['lote','hoja_origen','celda_origen','texto'],
  sep_iua_v2_campus: ['lote','fila_origen','id_institucion','clave_campus','descripcion'],
  sep_iua_v2_carreras: ['lote','fila_origen','id_institucion','id_nivel','id_carrera','clave_carrera','descripcion'],
  sep_iua_v2_asignaturas: ['lote','fila_origen','id_institucion','id_carrera','id_asignatura','clave_asignatura','descripcion','nota_origen'],
  sep_iua_v2_rvoe: ['lote','fila_origen','no_rvoe','fecha_rvoe','fecha_origen','calif_minima','calif_maxima','minima_aprobatoria'],
  sep_iua_v2_programas: ['lote','fila_origen','id_institucion','clave_campus','id_asignatura','id_carrera','no_rvoe','fecha_rvoe','fecha_origen','clave_plan','responsable_informado'],
  sep_iua_v2_oferta_propuesta: ['lote','fila_campus_destino','id_institucion','id_carrera_origen','rvoe_referencia','clave_plan_referencia','estado'],
  sep_iua_campus_vinculos: ['lote','fila_campus','id_institucion','plantel_id','evidencia','usuario_id','fecha'],
  sep_iua_nivel_vinculos: ['lote','fila_campus','id_institucion','id_nivel','nivel_id','usuario_id','fecha'],
  sep_iua_publicaciones: ['carrera_id','lote','id_institucion','id_carrera','fila_campus','no_rvoe','evidencia','usuario_id','fecha'],
  sep_iua_malla: ['carrera_id','materia_id','id_asignatura','clave_oficial'],
} as const;
type TablaIuaEscritura = keyof typeof columnas;
type Valor = string | number | Date | null;

/** Las tablas de referencia no tienen metadata ORM: los identificadores son fijos
 * y todos los valores se enlazan como parámetros en la transacción del llamador. */
export async function insertarIua(m: EntityManager, tabla: TablaIuaEscritura, filas: ReadonlyArray<Record<string, Valor>>) {
  if (!filas.length) return;
  if (!Object.prototype.hasOwnProperty.call(columnas, tabla)) throw new Error('Tabla de referencia no admitida');
  const cols: readonly string[] = columnas[tabla];
  const motor = m.connection.options.type;
  if (motor !== 'mysql' && motor !== 'mssql') throw new Error('Motor de referencia no admitido');
  const escapar = (s: string) => motor === 'mysql' ? '\x60'+s+'\x60' : '['+s+']';
  for (let inicio=0; inicio<filas.length; inicio+=100) {
    const parametros: Valor[] = [];
    const grupos = filas.slice(inicio,inicio+100).map(fila => {
      if (Object.keys(fila).length!==cols.length || cols.some(c=>!Object.prototype.hasOwnProperty.call(fila,c)||fila[c]===undefined)) throw new Error('Columnas de referencia no coinciden con la migración');
      return '('+cols.map(c=>{
        const indice=parametros.length;
        parametros.push(fila[c]);
        return motor==='mysql'?'?':'@'+indice;
      }).join(',')+')';
    });
    await m.query('INSERT INTO '+escapar(tabla)+' ('+cols.map(escapar).join(',')+') VALUES '+grupos.join(','),parametros);
  }
}
