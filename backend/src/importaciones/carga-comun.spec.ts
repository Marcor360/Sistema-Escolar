import { BadRequestException } from '@nestjs/common';
import { claveDe, controlDuplicados, evaluarFilas, importe } from './carga-comun';

it.each([
  ['1500', 1500], ['1500.50', 1500.5], ['1,500.50', 1500.5], ['$ 12,345,678', 12345678], ['', undefined], [undefined, undefined],
])('lee el importe %s', (texto, esperado) => expect(importe(texto)).toBe(esperado));

it.each(['1.500,50', '15,00', 'mil', '-5', '1e3'])('rechaza el importe ambiguo %s', (texto) => expect(importe(texto)).toBeNaN());

it('separa válidas, duplicadas y erróneas conservando el número de fila', async () => {
  const registrar = controlDuplicados([claveDe('ya')]);
  const filas: Record<string, string>[] = [{ clave: 'nueva' }, { clave: ' YA ' }, { clave: 'NUEVA' }, { clave: '' }, { otra: 'x' }];
  const resultado = await evaluarFilas<string>(filas, ['clave'], async ({ clave }) => {
    if (!clave) throw new BadRequestException('Falta clave');
    registrar(claveDe(clave));
    return clave;
  });
  expect(resultado.validas).toEqual(['nueva']);
  expect(resultado.duplicados.map((d) => d.fila)).toEqual([3, 4]);
  expect(resultado.errores.map((e) => e.fila)).toEqual([5, 6]);
});

it('un fallo inesperado detiene la carga en lugar de reportarse como error de fila', async () => {
  await expect(evaluarFilas([{ clave: 'a' }], ['clave'], async () => { throw new Error('conexión perdida'); })).rejects.toThrow('conexión perdida');
});
