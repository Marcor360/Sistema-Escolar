import { plantillaIua, leerInstitucionalIua, validarRelacionesIua, DatosIua } from './institucional-iua.formato';
describe('formato institucional IUA',()=>{
  it('genera diez hojas y rechaza un libro vacío sin inventar registros',async()=>{
    const libro=plantillaIua();expect(libro.worksheets).toHaveLength(10);
    await expect(leerInstitucionalIua(Buffer.from(await libro.xlsx.writeBuffer()),'plantilla.xlsx')).rejects.toThrow();
  });
  it('rechaza archivos de otro formato',async()=>{await expect(leerInstitucionalIua(Buffer.from('CSV'),'archivo.csv')).rejects.toThrow();});
  it('rechaza programas con referencias huérfanas',()=>{
    const d:DatosIua={instituciones:[{id_institucion:'20401'}],catalogos:[{tipo:'NIVEL',id_oficial:'81'}],instrucciones:[],notas_layout:[],campus:[{fila_origen:2,id_institucion:'20401',clave_campus:'150701'}],carreras:[{id_institucion:'20401',id_carrera:1,id_nivel:'81'}],asignaturas:[{id_institucion:'20401',id_carrera:1,id_asignatura:1}],rvoe:[{no_rvoe:'123',fecha_rvoe:'2020-01-01',calif_minima:5,calif_maxima:10,minima_aprobatoria:6}],programas:[{id_institucion:'20401',id_carrera:1,id_asignatura:1,no_rvoe:'999',fecha_rvoe:'2020-01-01',clave_campus:'150701',clave_plan:'2020'}],oferta_propuesta:[]};
    expect(()=>validarRelacionesIua(d)).toThrow();
    d.programas[0].no_rvoe='123';expect(()=>validarRelacionesIua(d)).not.toThrow();
  });
});
