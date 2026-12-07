import { acreditaIua, ReglaIua, resultadoIuaValido, validarNotaFinalIua } from './regla-iua';
const regla:ReglaIua={lote:'a'.repeat(64),no_rvoe:'RVOE',fecha_rvoe:'2020-01-01',minima:5,maxima:10,aprobatoria:7,id_institucion:'20401',id_carrera:1,id_nivel:'82',clave_carrera:'123',clave_campus:'456',clave_plan:'2020'};
describe('Regla oficial IUA',()=>{
  it('diferencia resultado válido y acreditado sin redondear',()=>{
    expect(resultadoIuaValido(regla,6.99,10)).toBe(true);expect(acreditaIua(regla,6.99,10)).toBe(false);
    expect(acreditaIua(regla,7,10)).toBe(true);expect(acreditaIua({...regla,aprobatoria:8},7,10)).toBe(false);
    expect(acreditaIua(regla,70,100)).toBe(false);expect(acreditaIua(regla,null,10)).toBe(false);
  });
  it('rechaza final fuera de escala sin modificar ni convertir notas',()=>{
    expect(()=>validarNotaFinalIua(regla,{regimenEvaluacion:'CUATRO_PARCIALES_10'},4.9)).toThrow();
    expect(()=>validarNotaFinalIua(regla,{regimenEvaluacion:'CUATRO_PARCIALES_10'},5)).not.toThrow();
    expect(()=>validarNotaFinalIua(null,{regimenEvaluacion:'LEGADO_100'},40)).not.toThrow();
  });
});
