import { createHash } from 'crypto';
import { buffer } from 'stream/consumers';
import { gunzipSync } from 'zlib';
import type { EntityManager } from 'typeorm';
import { comprimirExpediente } from './comprimir-expediente';

it('exporta contenido y metadatos completos y rechaza un adjunto alterado', async () => {
  const contenido = Buffer.from('Evidencia de prueba');
  const documento = { id: 1, sha256: createHash('sha256').update(contenido).digest('hex') };
  const expediente = {
    documentos: [documento],
    calificaciones: [{ nota: 95 }],
    boletas: [],
  } as unknown as Parameters<typeof comprimirExpediente>[0];
  const manager = {
    find: async (_: unknown, opciones: { where: { tipo: string } }) => [
      {
        orden: 0,
        datos: (opciones.where.tipo === 'CONTENIDO' ? contenido : Buffer.from('{}')).toString('base64'),
      },
    ],
  } as EntityManager;
  const gzip = await buffer(comprimirExpediente(expediente, manager));
  expect(JSON.parse(gunzipSync(gzip).toString())).toEqual({
    ...expediente,
    documentos: [{ ...documento, contenido: contenido.toString('base64'), instantanea: '{}' }],
  });
  documento.sha256 = 'incorrecta';
  await expect(buffer(comprimirExpediente(expediente, manager))).rejects.toThrow('huella inconsistente');
});
