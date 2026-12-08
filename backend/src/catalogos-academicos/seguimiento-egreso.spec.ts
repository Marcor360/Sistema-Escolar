import { desgloseOptativas, seguimientoDocumentalEgreso } from './seguimiento-egreso';
describe('Seguimiento propio de egreso', () => {
  it('distingue expediente inexistente, documento y pendiente', () => {
    const fecha = new Date('2026-01-01T00:00:00.000Z');
    expect(seguimientoDocumentalEgreso(false, []).map(d => d.estado)).toEqual(['SIN_EXPEDIENTE','SIN_EXPEDIENTE','SIN_EXPEDIENTE']);
    expect(seguimientoDocumentalEgreso(true, [{tipo:'NO_ADEUDO',createdAt:fecha}])[0]).toEqual({tipo:'NO_ADEUDO',estado:'DOCUMENTADO',fecha:fecha.toISOString()});
    expect(seguimientoDocumentalEgreso(true, [])[1].estado).toBe('PENDIENTE');
  });
  it('cuenta las optativas sin inventar el número exigido ni acreditaciones', () => {
    const materias = [{tipo:'OPTATIVA' as const,codigoEstado:'ACREDITADA' as const},{tipo:null,codigoEstado:'POR_CURSAR' as const}];
    expect(desgloseOptativas(materias,true)).toEqual({obligatorias:{total:0,acreditadas:0},optativas:{total:1,acreditadas:1},sinTipo:1});
    expect(desgloseOptativas(materias,false).optativas.acreditadas).toBeNull();
  });
});
