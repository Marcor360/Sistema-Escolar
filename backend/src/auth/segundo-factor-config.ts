import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'crypto';
import { ROLES_POR_PORTAL } from '../common/portales';

const ALGORITMO = 'aes-256-gcm';

/** Falla al arrancar si la configuración dejaría al personal sin poder activar su verificación. */
export class ConfigSegundoFactor {
  readonly rolesObligatorios: readonly string[];
  private readonly clave: Buffer | null;

  constructor(config: Pick<ConfigService, 'get'>) {
    const clave = config.get<string>('MFA_CLAVE')?.trim();
    if (clave && !/^[a-fA-F0-9]{64}$/.test(clave)) throw new Error('Configuración inválida: MFA_CLAVE');
    this.clave = clave ? Buffer.from(clave, 'hex') : null;
    const roles = (config.get<string>('MFA_ROLES_OBLIGATORIOS') ?? '').split(',').map((r) => r.trim()).filter(Boolean);
    if (roles.some((r) => !(ROLES_POR_PORTAL.WEB as string[]).includes(r)) || (roles.length && !this.clave)) {
      throw new Error('Configuración inválida: MFA_ROLES_OBLIGATORIOS');
    }
    this.rolesObligatorios = roles;
  }

  get disponible() { return this.clave !== null; }

  /** El identificador de la cuenta se autentica: un secreto copiado a otra cuenta no descifra. */
  cifrar(secreto: Buffer, usuarioId: number): string {
    const iv = randomBytes(12);
    const cifrador = createCipheriv(ALGORITMO, this.exigirClave(), iv).setAAD(Buffer.from(String(usuarioId)));
    const datos = Buffer.concat([cifrador.update(secreto), cifrador.final()]);
    return Buffer.concat([iv, cifrador.getAuthTag(), datos]).toString('base64');
  }

  descifrar(valor: string, usuarioId: number): Buffer {
    const datos = Buffer.from(valor, 'base64');
    const descifrador = createDecipheriv(ALGORITMO, this.exigirClave(), datos.subarray(0, 12), { authTagLength: 16 })
      .setAAD(Buffer.from(String(usuarioId))).setAuthTag(datos.subarray(12, 28));
    return Buffer.concat([descifrador.update(datos.subarray(28)), descifrador.final()]);
  }

  huellaRecuperacion(codigo: string, usuarioId: number): string {
    return createHmac('sha256', this.exigirClave()).update(`recuperacion:${usuarioId}:${codigo}`).digest('hex');
  }

  private exigirClave(): Buffer {
    if (!this.clave) throw new Error('MFA_CLAVE no configurada');
    return this.clave;
  }
}
