import { ConfigSegundoFactor } from './segundo-factor-config';

const crear = (valores: { MFA_CLAVE?: string; MFA_ROLES_OBLIGATORIOS?: string }) => new ConfigSegundoFactor({ get: (nombre: keyof typeof valores) => valores[nombre] } as never);
const MFA_CLAVE = 'ab'.repeat(32);

describe('ConfigSegundoFactor', () => {
  it('queda apagada sin configuración y no obliga a nadie', () => {
    const config = crear({});
    expect(config.disponible).toBe(false);
    expect(config.rolesObligatorios).toEqual([]);
  });

  it.each([
    { MFA_CLAVE: 'corta' },
    { MFA_ROLES_OBLIGATORIOS: 'DIRECTOR' },
    { MFA_CLAVE, MFA_ROLES_OBLIGATORIOS: 'DIRECTOR,ALUMNO' },
    { MFA_CLAVE, MFA_ROLES_OBLIGATORIOS: 'RECTOR' },
  ])('impide arrancar con %j', (valores) => expect(() => crear(valores)).toThrow('Configuración inválida'));

  it('cifra el secreto ligado a su cuenta', () => {
    const config = crear({ MFA_CLAVE, MFA_ROLES_OBLIGATORIOS: 'SUPERADMIN, DIRECTOR' });
    const cifrado = config.cifrar(Buffer.from('secreto'), 7);
    expect(config.descifrar(cifrado, 7).toString()).toBe('secreto');
    expect(() => config.descifrar(cifrado, 8)).toThrow();
    expect(cifrado).not.toContain(Buffer.from('secreto').toString('base64'));
    expect(config.rolesObligatorios).toEqual(['SUPERADMIN', 'DIRECTOR']);
  });
});
