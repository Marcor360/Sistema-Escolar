import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PASO_MS = 30_000;
const DIGITOS = 6;
/** Acepta el código anterior y el siguiente para tolerar relojes desfasados. */
const TOLERANCIA = 1;

export const generarSecreto = () => randomBytes(20);

/** Base32 sin relleno (RFC 4648), el formato que leen las aplicaciones de autenticación. */
export function base32(datos: Buffer): string {
  let bits = 0, acumulado = 0, salida = '';
  for (const byte of datos) {
    acumulado = (acumulado << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      salida += ALFABETO[(acumulado >>> bits) & 31];
    }
    acumulado &= (1 << bits) - 1;
  }
  return bits ? salida + ALFABETO[(acumulado << (5 - bits)) & 31] : salida;
}

export const pasoDe = (instante: number) => Math.floor(instante / PASO_MS);

/** TOTP con HMAC-SHA1, 6 dígitos y 30 segundos (RFC 6238). */
export function codigoTotp(secreto: Buffer, paso: number): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const hmac = createHmac('sha1', secreto).update(contador).digest();
  const inicio = hmac[hmac.length - 1] & 15;
  const numero = (hmac.readUInt32BE(inicio) & 0x7fffffff) % 10 ** DIGITOS;
  return String(numero).padStart(DIGITOS, '0');
}

/** Devuelve el paso aceptado, o null. Un paso ya usado nunca vuelve a aceptarse. */
export function verificarTotp(secreto: Buffer, codigo: string, ultimoPaso: number, ahora = Date.now()): number | null {
  if (!/^\d{6}$/.test(codigo)) return null;
  const actual = pasoDe(ahora);
  for (let paso = actual - TOLERANCIA; paso <= actual + TOLERANCIA; paso++) {
    if (paso > ultimoPaso && timingSafeEqual(Buffer.from(codigoTotp(secreto, paso)), Buffer.from(codigo))) return paso;
  }
  return null;
}

export function uriTotp(secreto: Buffer, cuenta: string, emisor: string): string {
  const etiqueta = `${encodeURIComponent(emisor)}:${encodeURIComponent(cuenta)}`;
  return `otpauth://totp/${etiqueta}?secret=${base32(secreto)}&issuer=${encodeURIComponent(emisor)}`;
}
