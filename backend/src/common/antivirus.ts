import { ServiceUnavailableException } from '@nestjs/common';
import { execFile } from 'child_process';

/** ClamAV local: sin shell y sin aceptar el archivo si el análisis no termina. */
export function escanearArchivo(ruta: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile('clamdscan', ['--no-summary', '--', ruta], { timeout: 30000, maxBuffer: 4096 }, (error) => {
      if (error)
        reject(new ServiceUnavailableException('El antivirus rechazó el archivo o no está disponible; no se publicó.'));
      else resolve();
    });
  });
}
