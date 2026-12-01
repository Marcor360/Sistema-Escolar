import { createHash } from 'crypto';
import { readFile } from 'fs/promises';
import { Readable } from 'stream';
import { createGzip } from 'zlib';
import { EntityManager } from 'typeorm';
import { rutaOficial } from '../boletas/boleta-oficial';
import { leerContenido } from './contenido-egreso';
import type { expedienteHistorico } from './expediente-historico';

type Expediente = Awaited<ReturnType<typeof expedienteHistorico>>;
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

// Los identificadores de los adjuntos inmutables pertenecen a la instantánea del expediente.
async function* serializar(expediente: Expediente, manager: EntityManager) {
  yield '{';
  let separador = '';
  for (const [clave, valor] of Object.entries(expediente)) {
    yield separador + JSON.stringify(clave) + ':';
    separador = ',';
    if (!Array.isArray(valor)) {
      yield JSON.stringify(valor);
      continue;
    }
    yield '[';
    for (let i = 0; i < valor.length; i++) {
      let registro = valor[i];
      if (clave === 'documentos') {
        const documento = expediente.documentos[i];
        const bytes = await leerContenido(manager, documento.id, 'CONTENIDO');
        if (sha256(bytes) !== documento.sha256) throw new Error('Evidencia con huella inconsistente');
        const instantanea = await leerContenido(manager, documento.id, 'INSTANTANEA');
        registro = {
          ...documento,
          contenido: bytes.toString('base64'),
          instantanea: instantanea.toString('utf8'),
        };
      } else if (clave === 'boletas') {
        const boleta = expediente.boletas[i];
        if (boleta.archivoOficial) {
          const ruta = rutaOficial(
            { alumnoId: expediente.alumno.id, id: boleta.inscripcionId },
            boleta.archivoOficial,
          );
          const pdf = await readFile(ruta);
          yield (i ? ',' : '') + JSON.stringify({ ...boleta, pdf: pdf.toString('base64'), sha256: sha256(pdf) });
          continue;
        }
      }
      yield (i ? ',' : '') + JSON.stringify(registro);
    }
    yield ']';
  }
  yield '}';
}

export function comprimirExpediente(expediente: Expediente, manager: EntityManager) {
  return Readable.from(serializar(expediente, manager)).compose(createGzip());
}
