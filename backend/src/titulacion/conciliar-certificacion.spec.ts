import { conciliarCertificacion } from './conciliar-certificacion';
const a={clave:'A',idAsignatura:'001',idTipoAsignatura:'1',creditos:'4'};
const perfil={decimalesPromedio:2,asignaturas:[a]};
describe('Conciliación del perfil autorizado',()=>{
  it('acepta los datos correspondientes y no sustituye valores oficiales',()=>{
    const configuracion={decimalesPromedio:2,asignaturas:[{...a,creditos:'4.0'}]};
    expect(()=>conciliarCertificacion(configuracion,perfil)).not.toThrow();
    expect(perfil.asignaturas[0].creditos).toBe('4');
  });
  it('rechaza cambiar créditos, tipo, código oficial o decimales por configuración operativa',()=>{
    for(const cambios of [{creditos:'5'},{idAsignatura:'002'},{idTipoAsignatura:'2'}])
      expect(()=>conciliarCertificacion({decimalesPromedio:2,asignaturas:[{...a,...cambios}]},perfil)).toThrow();
    expect(()=>conciliarCertificacion({...perfil,decimalesPromedio:1},perfil)).toThrow();
    expect(()=>conciliarCertificacion({...perfil,asignaturas:[]},perfil)).toThrow();
  });
});
