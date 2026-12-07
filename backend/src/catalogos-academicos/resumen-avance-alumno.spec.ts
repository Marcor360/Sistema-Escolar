import { resumenAvanceAlumno } from './resumen-avance-alumno';
describe('Resumen propio de avance curricular',()=>{
  it('no concede créditos ni acredita materias pendientes de resolución',()=>{
    const r=resumenAvanceAlumno([
      {codigoEstado:'ACREDITADA',creditos:4},
      {codigoEstado:'POR_CONCILIAR',creditos:5},
      {codigoEstado:'EN_CURSO',creditos:3},
      {codigoEstado:'POR_CURSAR',creditos:2},
    ],true);
    expect(r).toMatchObject({total:4,porcentaje:25,creditosPlan:14,creditosAcreditados:4,conclusionCurricular:false});
    expect(r.conteos?.ACREDITADA).toBe(1);
  });
  it('conserva la diferencia entre desconocido y cero y no supone acreditación sin regla',()=>{
    expect(resumenAvanceAlumno([{codigoEstado:'ACREDITADA',creditos:null}],true)).toMatchObject({creditosPlan:null,creditosAcreditados:null,conclusionCurricular:true});
    expect(resumenAvanceAlumno([{codigoEstado:'SIN_REGLA',creditos:4}],false)).toMatchObject({conteos:null,porcentaje:null,creditosAcreditados:null,conclusionCurricular:null});
    expect(resumenAvanceAlumno([],true).porcentaje).toBeNull();
  });
  it('no presenta 100 por ciento cuando falta una materia',()=>{
    const r=resumenAvanceAlumno([...Array.from({length:999},()=>({codigoEstado:'ACREDITADA' as const,creditos:0})),{codigoEstado:'POR_CURSAR',creditos:0}],true);
    expect(r.porcentaje).toBe(99);
  });
});
