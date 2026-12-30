import { Not } from 'typeorm';
import type { Repository, DataSource, EntityManager } from 'typeorm';
import { DispositivoAcceso } from '../entities/dispositivo-acceso.entity';
import { Usuario } from '../entities/usuario.entity';
import type { PasswordResetToken } from '../entities/password-reset-token.entity';
import type { BitacoraActividad } from '../entities/bitacora-actividad.entity';
import type { JwtService } from '@nestjs/jwt';
import type { CorreoAccesoOutboxService } from './correo-acceso-outbox.service';
import type { ConfigService } from '@nestjs/config';
import { stub } from '../test-utils/stub';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'crypto';
import { UnauthorizedException } from '@nestjs/common';
import * as password from '../common/password-bcrypt';
import { AuthService } from './auth.service';
import { SegundoFactorService } from './segundo-factor.service';

const sinSegundoFactor = stub<SegundoFactorService>({ activo: jest.fn().mockResolvedValue(false), pendiente: jest.fn().mockResolvedValue(false) });

const usuario = async (roles: string[]) => ({
  id: 1,
  email: 'demo@escuela.mx',
  passwordHash: await bcrypt.hash('Correcta123', 4),
  nombreCompleto: 'Demo Usuario',
  roles: roles.map((clave) => ({ clave })),
});

describe('AuthService.login', () => {
  const crear = async (roles: string[]) => {
    const repo = { findOne: jest.fn().mockResolvedValue(await usuario(roles)) };
    const bitacora = { insert: jest.fn().mockResolvedValue(undefined) };
    const jwt = { sign: jest.fn().mockReturnValue('token') };
    const config = { get: jest.fn((key: string) => (key === 'JWT_EXPIRES_MOVIL' ? '30d' : '8h')) };
    const sessions = {
      exists: jest.fn().mockResolvedValue(false),
      create: jest.fn().mockImplementation((s: Record<string, unknown>) => s),
      save: jest.fn(async (s) => s),
      findOne: jest.fn().mockResolvedValue({ id: 1 }),
    };
    const manager = { getRepository: jest.fn(() => sessions) };
    const source = { ...manager, manager };
    const service = new AuthService(
      stub<Repository<Usuario>>(repo),
      stub<Repository<PasswordResetToken>>({}),
      stub<Repository<BitacoraActividad>>(bitacora),
      stub<JwtService>(jwt),
      stub<CorreoAccesoOutboxService>({}),
      stub<ConfigService>(config),
      stub<DataSource>(source),
      sinSegundoFactor,
    );
    return { service, jwt, bitacora, repo, sessions };
  };

  it.each([true, false])('informa acceso previo sin filtrar portal o vigencia: %s', async (accesoPrevio) => {
    const { service, sessions } = await crear(['ALUMNO']);
    sessions.exists.mockResolvedValue(accesoPrevio);
    expect(await service.me({ sub: 1, sid: 'actual', email: 'demo@escuela.mx', nombre: 'Demo', roles: ['ALUMNO'] }))
      .toMatchObject({ accesoPrevio });
    expect(sessions.exists).toHaveBeenCalledWith({ where: { usuarioId: 1, id: Not('actual') } });
  });

  it('rechaza alumno en portal WEB', async () => {
    const { service } = await crear(['ALUMNO']);
    await expect(service.login('demo@escuela.mx', 'Correcta123', 'WEB')).rejects.toThrow(
      'Tu cuenta es de alumno. Ingresa al Portal Alumno de la escuela.',
    );
  });

  it('rechaza personal en portal MOVIL', async () => {
    const { service } = await crear(['ADMINISTRATIVO']);
    await expect(service.login('demo@escuela.mx', 'Correcta123', 'MOVIL')).rejects.toThrow(
      'Esta app es solo para alumnos. El personal ingresa por el portal web.',
    );
  });

  it('verifica una contraseña aunque el correo no exista, para no revelarlo por el tiempo de respuesta', async () => {
    const { service, repo } = await crear(['ADMINISTRATIVO']);
    repo.findOne.mockResolvedValue(null as never);
    const comparar = jest.spyOn(password, 'compararPassword');
    await expect(service.login('nadie@escuela.mx', 'Correcta123', 'WEB')).rejects.toThrow('Credenciales inválidas');
    expect(comparar).toHaveBeenCalledWith('Correcta123', password.HASH_SIN_CUENTA);
    comparar.mockRestore();
  });

  it('rechaza cuenta pendiente aunque la contraseña sea correcta', async () => {
    const { service, repo, jwt } = await crear(['ADMINISTRATIVO']);
    repo.findOne.mockResolvedValue({ ...(await usuario(['ADMINISTRATIVO'])), activacionPendiente: true } as never);
    await expect(service.login('demo@escuela.mx', 'Correcta123', 'WEB')).rejects.toThrow('necesita activación');
    expect(jwt.sign).not.toHaveBeenCalled();
  });

  it('firma token en caso feliz', async () => {
    const { service, jwt, repo } = await crear(['ADMINISTRATIVO']);
    const respuesta = await service.login('demo@escuela.mx', 'Correcta123', 'WEB');
    expect(respuesta).toMatchObject({ accessToken: 'token' });
    expect(JSON.stringify(respuesta)).not.toContain('passwordHash');
    expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ roles: ['ADMINISTRATIVO'] }), { expiresIn: '15m' });
    expect(repo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({ passwordHash: true, segundoNombre: true }),
      }),
    );
  });

  it('persiste la actividad inicial sin milisegundos para MySQL DATETIME', async () => {
    const { service, sessions } = await crear(['ADMINISTRATIVO']);
    await service.login('demo@escuela.mx', 'Correcta123', 'WEB');
    expect(sessions.create.mock.calls[0][0].ultimaActividadEn.getMilliseconds()).toBe(0);
  });

  it('permite alumno en MOVIL', async () => {
    const { service } = await crear(['ALUMNO']);
    await expect(service.login('demo@escuela.mx', 'Correcta123', 'MOVIL')).resolves.toMatchObject({
      accessToken: 'token',
    });
  });

  it('limita login y perfil móvil a ALUMNO aunque la cuenta tenga SUPERADMIN', async () => {
    const { service, jwt } = await crear(['ALUMNO', 'SUPERADMIN']);
    const respuesta = await service.login('demo@escuela.mx', 'Correcta123', 'MOVIL');
    if (!('usuario' in respuesta)) throw new Error('No debe pedir segundo factor');
    expect(respuesta.usuario.roles).toEqual(['ALUMNO']);
    expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ roles: ['ALUMNO'] }), { expiresIn: '15m' });
    expect(await service.me({ ...respuesta.usuario, portal: 'MOVIL' })).toMatchObject({ roles: [{ clave: 'ALUMNO' }] });
  });

  it('registra el intento fallido en la bitácora con contraseña incorrecta', async () => {
    const { service, bitacora } = await crear(['ALUMNO']);
    await expect(service.login('demo@escuela.mx', 'Incorrecta', 'MOVIL', '10.0.0.1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(bitacora.insert).toHaveBeenCalledWith(
      expect.objectContaining({ usuarioId: 1, metodo: 'POST', ruta: 'auth/login:FALLIDO', ip: '10.0.0.1' }),
    );
  });

  it('registra PORTAL_RECHAZADO cuando el rol no corresponde al portal', async () => {
    const { service, bitacora } = await crear(['ALUMNO']);
    await expect(service.login('demo@escuela.mx', 'Correcta123', 'WEB')).rejects.toThrow();
    expect(bitacora.insert).toHaveBeenCalledWith(
      expect.objectContaining({ usuarioId: 1, ruta: 'auth/login:PORTAL_RECHAZADO' }),
    );
  });

  it('la bitácora nunca tumba el login aunque falle el insert', async () => {
    const { service, bitacora } = await crear(['ALUMNO']);
    bitacora.insert.mockRejectedValue(new Error('bd caída'));
    await expect(service.login('demo@escuela.mx', 'Correcta123', 'MOVIL')).resolves.toMatchObject({
      accessToken: 'token',
    });
  });

  it('me devuelve solo los campos de perfil aunque el repositorio incluya el hash', async () => {
    const repo = {
      findOne: jest.fn().mockResolvedValue({
        id: 1,
        email: 'demo@escuela.mx',
        passwordHash: 'hash-privado',
        nombre: 'Demo',
        apellidoPaterno: 'Usuario',
        apellidoMaterno: null,
        telefono: null,
        activo: true,
        roles: [{ id: 1, clave: 'ADMINISTRATIVO', nombre: 'Administrativo' }],
      }),
    };
    const service = new AuthService(
      stub<Repository<Usuario>>(repo),
      stub<Repository<PasswordResetToken>>({}),
      stub<Repository<BitacoraActividad>>({}),
      stub<JwtService>({}),
      stub<CorreoAccesoOutboxService>({}),
      stub<ConfigService>({}),
      stub<DataSource>({ getRepository: jest.fn(() => ({ exists: jest.fn().mockResolvedValue(false) })) }),
      sinSegundoFactor,
    );

    const respuesta = await service.me({
      sub: 1,
      email: 'demo@escuela.mx',
      nombre: 'Demo Usuario',
      roles: ['ADMINISTRATIVO'],
    });

    expect(JSON.stringify(respuesta)).not.toContain('hash-privado');
    expect(respuesta).not.toHaveProperty('passwordHash');
  });
});

describe('AuthService.forgotPassword / resetPassword', () => {
  const crear = () => {
    const usuarios = { findOne: jest.fn(), update: jest.fn().mockResolvedValue(undefined) };
    const tokens = {
      update: jest.fn().mockResolvedValue(undefined),
      save: jest.fn((t) => Promise.resolve(t)),
      create: jest.fn().mockImplementation((t: Record<string, unknown>) => t),
      findOne: jest.fn(),
    };
    const notificaciones = { solicitar: jest.fn().mockResolvedValue(undefined) };
    const manager = {
      getRepository: jest.fn((entity) =>
        entity.name === 'Usuario'
          ? {
              findOne: jest.fn().mockResolvedValue({ id: 1, activo: true, passwordHash: 'hash', sessionVersion: 0 }),
              save: jest.fn().mockResolvedValue(undefined),
              update: jest.fn().mockResolvedValue({ affected: 1 }),
            }
          : {
              save: tokens.save,
              create: tokens.create,
              createQueryBuilder: jest.fn(() => ({
                update: jest.fn().mockReturnThis(),
                set: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                execute: jest.fn().mockResolvedValue({ affected: 1 }),
              })),
              update: jest.fn().mockResolvedValue({ affected: 1 }),
            },
      ),
    };
    const dataSource = { transaction: jest.fn((callback) => callback(manager)) };
    const service = new AuthService(
      stub<Repository<Usuario>>(usuarios),
      stub<Repository<PasswordResetToken>>(tokens),
      stub<Repository<BitacoraActividad>>({}),
      stub<JwtService>({}),
      stub<CorreoAccesoOutboxService>(notificaciones),
      stub<ConfigService>({}),
      stub<DataSource>(dataSource),
      sinSegundoFactor,
    );
    return { service, usuarios, tokens, notificaciones, dataSource };
  };

  it('persiste la solicitud sin esperar SMTP ni emitir tokens en HTTP', async () => {
    const outbox = { solicitar: jest.fn().mockResolvedValue(undefined) };
    const service = new AuthService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      outbox as never,
      {} as never,
      {} as never,
      sinSegundoFactor,
    );
    const respuesta = await service.forgotPassword('demo@escuela.mx');
    expect(outbox.solicitar).toHaveBeenCalledWith('demo@escuela.mx', 'RECUPERACION');
    expect(respuesta.mensaje).toContain('Si la cuenta existe');
  });
  it('no afirma que se recibió una solicitud si falla el commit duradero', async () => {
    const outbox = { solicitar: jest.fn().mockRejectedValue(new Error('BD no disponible')) };
    const service = new AuthService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      outbox as never,
      {} as never,
      {} as never,
      sinSegundoFactor,
    );
    await expect(service.forgotPassword('demo@escuela.mx')).rejects.toThrow('BD no disponible');
  });

  it('resetPassword acepta el token original aunque solo se persista su hash', async () => {
    const { service, tokens, dataSource } = crear();
    const tokenOriginal = 'abc123def456';
    const hash = createHash('sha256').update(tokenOriginal).digest('hex');
    tokens.findOne.mockResolvedValue({ id: 9, usuarioId: 1, expiraEn: new Date(Date.now() + 60_000) });

    await service.resetPassword(tokenOriginal, 'NuevaClave123');

    expect(tokens.findOne).toHaveBeenCalledWith({ where: { token: hash, usado: false } });
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
  });
});

describe('AuthService.logout', () => {
  it('incrementa la versión solo para el usuario y token actuales', async () => {
    const usuarios = { increment: jest.fn().mockResolvedValue({ affected: 1 }) };
    const service = new AuthService(
      stub<Repository<Usuario>>(usuarios),
      stub<Repository<PasswordResetToken>>({}),
      stub<Repository<BitacoraActividad>>({}),
      stub<JwtService>({}),
      stub<CorreoAccesoOutboxService>({}),
      stub<ConfigService>({}),
      stub<DataSource>({}),
      sinSegundoFactor,
    );

    await expect(
      service.logout({ sub: 7, ver: 3, email: 'demo@example.invalid', nombre: 'Demo', roles: ['ALUMNO'] }),
    ).resolves.toEqual({ mensaje: 'Sesión cerrada' });
    expect(usuarios.increment).toHaveBeenCalledWith({ id: 7, activo: true, sessionVersion: 3 }, 'sessionVersion', 1);
  });

  it('rechaza un logout repetido de un token revocado', async () => {
    const usuarios = { increment: jest.fn().mockResolvedValue({ affected: 0 }) };
    const service = new AuthService(
      stub<Repository<Usuario>>(usuarios),
      stub<Repository<PasswordResetToken>>({}),
      stub<Repository<BitacoraActividad>>({}),
      stub<JwtService>({}),
      stub<CorreoAccesoOutboxService>({}),
      stub<ConfigService>({}),
      stub<DataSource>({}),
      sinSegundoFactor,
    );

    await expect(
      service.logout({ sub: 7, ver: 3, email: 'demo@example.invalid', nombre: 'Demo', roles: ['ALUMNO'] }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('Correo de seguridad tras inicio de sesión', () => {
  async function contexto() {
    const cuenta = {
      id: 8, email: 'prueba@example.test', nombreCompleto: 'Prueba',
      passwordHash: await bcrypt.hash('Segura123', 4), roles: [{ clave: 'ADMINISTRATIVO' }],
    };
    const registrados = new Set<string>();
    const crear = jest.fn((valor: unknown) => valor);
    const guardarSesion = jest.fn().mockResolvedValue(undefined);
    const avisos = { encolarEnTransaccion: jest.fn().mockResolvedValue(undefined) };
    const service = new AuthService(
      stub<Repository<Usuario>>({ findOne: jest.fn().mockResolvedValue(cuenta) }),
      stub<Repository<PasswordResetToken>>({}),
      stub<Repository<BitacoraActividad>>({}),
      stub<JwtService>({ sign: jest.fn().mockReturnValue('token') }),
      stub<CorreoAccesoOutboxService>({}),
      stub<ConfigService>({}),
      stub<DataSource>({
        getRepository: jest.fn(() => ({ create: crear, save: guardarSesion })),
        transaction: jest.fn(async (operacion: (manager: EntityManager) => Promise<unknown>) => {
          const confirmados: string[] = [];
          const manager = { getRepository: (entidad: unknown) => entidad === Usuario
            ? { findOneOrFail: jest.fn().mockResolvedValue({ id: cuenta.id }) }
            : entidad === DispositivoAcceso
              ? {
                existsBy: async ({ huella }: { huella: string }) => registrados.has(huella),
                insert: async ({ huella }: { huella: string }) => { confirmados.push(huella); },
              }
              : { save: async () => undefined } };
          await operacion(manager as unknown as EntityManager);
          confirmados.forEach(hash => registrados.add(hash));
        }),
      }),
      sinSegundoFactor,
      avisos as never,
    );
    const iniciar = (dispositivoId?: string) => service.login(cuenta.email, 'Segura123', 'WEB', undefined, undefined, false, dispositivoId);
    return { iniciar, registrados, avisos, guardarSesion };
  }

  it('avisa una sola vez por dispositivo y distingue dos navegadores del mismo tipo', async () => {
    const { iniciar, registrados, avisos } = await contexto();
    await iniciar('7b5648a0-bc65-4035-91b9-a9fc15c15270');
    await iniciar('7b5648a0-bc65-4035-91b9-a9fc15c15270');
    await iniciar('85becf4a-31b1-4315-85b0-fb17bd54730b');
    await iniciar(); // Clientes instalados antes de incorporar el identificador.
    expect(avisos.encolarEnTransaccion).toHaveBeenCalledTimes(2);
    expect(avisos.encolarEnTransaccion).toHaveBeenCalledWith(expect.anything(), 8, 'INGRESO', expect.any(String));
    expect([...registrados]).toEqual([expect.stringMatching(/^[a-f0-9]{64}$/), expect.stringMatching(/^[a-f0-9]{64}$/)]);
  });

  it('permite iniciar sesión y vuelve a intentar reconocer el dispositivo si la cola falla', async () => {
    const { iniciar, registrados, avisos, guardarSesion } = await contexto();
    const dispositivo = '7b5648a0-bc65-4035-91b9-a9fc15c15270';
    avisos.encolarEnTransaccion.mockRejectedValueOnce(new Error('cola desconectada'));
    await expect(iniciar(dispositivo)).resolves.toMatchObject({ accessToken: 'token' });
    expect(guardarSesion).toHaveBeenCalledTimes(1);
    expect(registrados.size).toBe(0);
    await iniciar(dispositivo);
    expect(registrados.size).toBe(1);
    expect(avisos.encolarEnTransaccion).toHaveBeenCalledTimes(2);
  });
});
