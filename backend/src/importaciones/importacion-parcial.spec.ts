import { CargosService } from '../finanzas/cargos.service';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { ImportacionesService } from './importaciones.service';
import { ScopeService } from '../planteles/scope.service';

const service = new ImportacionesService(
  {} as DataSource, {} as ScopeService,
  { getOrThrow: () => 'clave-privada-de-prueba-para-importacion-parcial' } as unknown as ConfigService, {} as CargosService
);
let identidad = 0;
const alumno = (matricula: string, correo: string, proveedor = 'Microsoft 365') => ({
  matricula, correoInstitucional: correo, correoProveedor: proveedor,
  nombre: 'Rosa', apellidoPaterno: 'Prueba', apellidoMaterno: 'Ficticia', curp: `${(++identidad).toString(26).padStart(4,'0').split('').map(c=>String.fromCharCode(65+parseInt(c,26))).join('')}010101MDFRRR09`, plantelId: '1',
});
function catalogos() {
  return {
    permitidos: null, planteles: new Map([[1, { activo: true }]]),
    grupos: new Map(), alumnos: new Map(), emails: new Set(['existente@iua.edu.mx']), curps: new Set<string>(),
    identificadores: new Set(['EXISTE']), inscripciones: new Set(), previas: new Map(), roles: new Map(),
  } as unknown as Parameters<ImportacionesService['evaluarAlumnos']>[1];
}
describe('Carga parcial de alumnos', () => {
  it('acepta solo los nuevos, omite existentes e identifica los que deben corregirse', async () => {
    const filas = [
      alumno('NUEVO001', 'nuevo@iua.edu.mx'),
      alumno('EXISTE', 'otro@iua.edu.mx'),
      alumno('NUEVO002', 'existente@iua.edu.mx'),
      alumno('INVALIDO', 'correo-mal-formado'),
      alumno('NUEVO001', 'nuevo@iua.edu.mx'),
      alumno('NUEVO003', 'otro3@iua.edu.mx', ''),
    ];
    const resultado = await service['evaluarAlumnos'](filas, catalogos());
    expect(resultado.validas).toHaveLength(1);
    expect(resultado.duplicados.map((f) => f.fila)).toEqual([3, 4, 6]);
    expect(resultado.errores.map((f) => f.fila)).toEqual([5, 7]);
  });
  it('una fila inválida no reserva correo y permite un registro posterior correcto', async () => {
    const filas = [
      { ...alumno('BAD', 'nuevo@iua.edu.mx'), curp: 'NO_VALIDA' },
      alumno('BUENO', 'nuevo@iua.edu.mx'),
    ];
    const resultado = await service['evaluarAlumnos'](filas, catalogos());
    expect(resultado.validas).toHaveLength(1);
    expect(resultado.errores.map((e) => e.fila)).toEqual([2]);
    expect(resultado.duplicados).toHaveLength(0);
  });
  it('en un archivo de 10 alumnos con 9 ya registrados prepara exactamente 1 alta nueva', async () => {
    const filas = Array.from({ length: 10 }, (_, indice) =>
      alumno(`MATRICULA${indice}`, `alumno${indice}@iua.edu.mx`));
    const c = catalogos();
    for (let indice = 0; indice < 9; indice++) {
      c.emails.add(`alumno${indice}@iua.edu.mx`);
      c.identificadores.add(`MATRICULA${indice}`);
    }
    const resultado = await service['evaluarAlumnos'](filas, c);
    expect(resultado.validas).toHaveLength(1);
    expect(resultado.duplicados).toHaveLength(9);
    expect(resultado.errores).toHaveLength(0);
  });

  it('reprocesar el mismo archivo no produce nuevos registros', async () => {
    const filas = [alumno('NUEVO001', 'nuevo@iua.edu.mx')];
    const c = catalogos();
    c.emails.add('nuevo@iua.edu.mx');
    c.identificadores.add('NUEVO001');
    const resultado = await service['evaluarAlumnos'](filas, c);
    expect(resultado.validas).toHaveLength(0);
    expect(resultado.duplicados).toHaveLength(1);
    expect(resultado.errores).toHaveLength(0);
  });
});
