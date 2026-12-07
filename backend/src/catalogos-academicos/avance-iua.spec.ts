import { proyectarAvanceIua } from './avance-iua';
import { ReglaIua } from './regla-iua';
import { HistorialEgreso } from '../titulacion/historial-egreso';
const regla:ReglaIua={lote:'a'.repeat(64),no_rvoe:'123',fecha_rvoe:'2020-01-01',minima:5,maxima:10,aprobatoria:7,id_institucion:'20401',id_carrera:1,id_nivel:'82',clave_carrera:'123',clave_campus:'456',clave_plan:'2020'};
const malla=[{materia_id:1,id_asignatura:1,clave_oficial:'01',clave:'A',nombre:'A'},{materia_id:2,id_asignatura:2,clave_oficial:'02',clave:'B',nombre:'B'}];
function fila(resultado:number,publicada=true):HistorialEgreso['materias'][number]{return {claseId:1,materia:'A',nombre:'A',creditos:0,carreraPlanId:8,ciclo:'2026',grupo:'X',intento:0,estado:'HISTORICA',resultado,escala:10,publicada,notas:[]};}
it('incluye las materias no cursadas y aplica el umbral del RVOE',()=>{
  const h:HistorialEgreso={inscripciones:[],materias:[fila(6)]};
  expect(proyectarAvanceIua(malla,h,8,regla).map(f=>f.estado)).toEqual(['NO_ACREDITADA','NO_CURSADA']);
  h.materias=[fila(7)];expect(proyectarAvanceIua(malla,h,8,regla)[0].estado).toBe('ACREDITADA');
});
it('no confunde resultados no publicados ni duplicados con acreditación',()=>{
  const h:HistorialEgreso={inscripciones:[],materias:[fila(8,false)]};
  expect(proyectarAvanceIua(malla,h,8,regla)[0].estado).toBe('PENDIENTE');
  h.materias=[fila(8),fila(9)];expect(proyectarAvanceIua(malla,h,8,regla)[0].estado).toBe('POR_CONCILIAR');
});
