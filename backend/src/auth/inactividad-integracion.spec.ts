import { UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Sesion } from '../entities/sesion.entity';
import { Usuario } from '../entities/usuario.entity';
import { Alumno } from '../entities/alumno.entity';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';

const ahora = new Date('2026-10-14T18:00:00Z');
const payload = { sub: 1, sid: 'sesion-uno', ver: 0, kind: 'ACCESS' as const, email: 'alumno@example.invalid', nombre: 'Alumno', roles: ['ALUMNO'] };
const usuario = { id: 1, email: 'alumno@example.invalid', nombreCompleto: 'Alumno',
  sessionVersion: 0, activo: true, roles: [{ clave: 'ALUMNO' }] };

const sinSegundoFactor = { activo: async () => false, pendiente: async () => false } as never;

describe('Sesiones inactivas: seguridad de la API', () => {
  beforeEach(() => jest.useFakeTimers({ now: ahora }));
  afterEach(() => jest.useRealTimers());

  function estrategia(ultimaActividadEn: Date | null, portal: 'WEB' | 'MOVIL' = 'WEB', roles = usuario.roles) {
    const builder = { update: jest.fn().mockReturnThis(), set: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), execute: jest.fn().mockResolvedValue({ affected: 1 }) };
    const sesiones = {
      findOne: jest.fn().mockResolvedValue({
        id: payload.sid, usuarioId: payload.sub, version: 0,
        expiraEn: new Date(ahora.getTime() + 60_000), ultimaActividadEn, portal,
      }),
      createQueryBuilder: jest.fn(() => builder),
    };
    const usuarios = { findOne: jest.fn().mockResolvedValue({ ...usuario, roles }),
      manager: { getRepository: jest.fn(() => sesiones) } };
    const strategy = new JwtStrategy({ getOrThrow: () => 'test-secret' } as never, usuarios as never,
      { findOne: jest.fn().mockResolvedValue({ id: 1 }) } as never, {} as never, sinSegundoFactor);
    return { sesiones, strategy, builder };
  }

  it('cierra acceso por JWT si la última actividad ocurrió hace 30 minutos', async () => {
    const { strategy, builder } = estrategia(new Date(ahora.getTime() - 1_800_000));
    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(builder.set).toHaveBeenCalledWith({ revocada: true });
    expect(builder.andWhere).toHaveBeenCalledWith(expect.stringContaining('ultima_actividad_en <= :umbral'), expect.objectContaining({ umbral: new Date(ahora.getTime() - 1_800_000) }));
  });

  it('no actualiza la actividad al validar una petición automática', async () => {
    const { strategy, sesiones } = estrategia(new Date(ahora.getTime() - 10_000));
    await expect(strategy.validate(payload)).resolves.toMatchObject({ sub: 1, sid: 'sesion-uno' });
    expect(sesiones.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('permite volver con un JWT móvil vigente aunque pasen 30 minutos', async () => {
    const { strategy, sesiones } = estrategia(new Date(ahora.getTime() - 1_800_000), 'MOVIL');
    await expect(strategy.validate(payload)).resolves.toMatchObject({ sub: 1, portal: 'MOVIL' });
    expect(sesiones.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('restringe roles de una cuenta multirrol incluso con un JWT anterior', async () => {
    const { strategy } = estrategia(ahora, 'MOVIL', [{ clave: 'ALUMNO' }, { clave: 'SUPERADMIN' }]);
    await expect(strategy.validate({ ...payload, roles: ['ALUMNO', 'SUPERADMIN'] }))
      .resolves.toMatchObject({ roles: ['ALUMNO'], portal: 'MOVIL' });
  });

  it('rechaza una sesión móvil que perdió el rol ALUMNO', async () => {
    const { strategy } = estrategia(ahora, 'MOVIL', [{ clave: 'SUPERADMIN' }]);
    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('no revoca una actividad actualizada entre lectura y revocación', async () => {
    const { strategy, sesiones, builder } = estrategia(new Date(ahora.getTime() - 1_800_000));
    builder.execute.mockResolvedValue({ affected: 0 });
    sesiones.findOne.mockResolvedValueOnce({ version: 0, expiraEn: new Date(ahora.getTime() + 60000), ultimaActividadEn: new Date(ahora.getTime() - 1800000) })
      .mockResolvedValueOnce({ version: 0, expiraEn: new Date(ahora.getTime() + 60000), ultimaActividadEn: ahora });
    await expect(strategy.validate(payload)).resolves.toMatchObject({ sub: 1 });
  });

  function servicioConRepo(sesiones: Record<string, unknown>, portal: 'WEB' | 'MOVIL' = 'MOVIL') {
    const source = { transaction: jest.fn(async (callback: (manager: {
      getRepository: (modelo: typeof Sesion) => typeof sesiones,
    }) => Promise<unknown>) => callback({ getRepository: () => sesiones })),
      getRepository: jest.fn(() => sesiones),
    };
    const jwt = { verify: jest.fn(() => ({ sub: 1, sid: 'sesion-uno', kind: 'REFRESH', portal })) };
    const auth = new AuthService({} as never, {} as never, {} as never, jwt as never,
      {} as never, {} as never, source as never, sinSegundoFactor);
    return { auth, source };
  }

  it('no permite renovar un refresh aunque el token criptográfico siga vigente', async () => {
    const sesiones = {
      findOne: jest.fn().mockResolvedValue({
        id: 'sesion-uno', usuarioId: 1, portal: 'WEB', revocada: false,
        expiraEn: new Date(ahora.getTime() + 60_000),
        ultimaActividadEn: new Date(ahora.getTime() - 1_800_000),
      }),
      save: jest.fn().mockResolvedValue(undefined),
    };
    const { auth } = servicioConRepo(sesiones, 'WEB');
    await expect(auth.refresh('token-refresco', 'WEB')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(sesiones.save).toHaveBeenCalledWith(expect.objectContaining({ revocada: true }));
  });

  it('renueva una sesión móvil inactiva si el refresh sigue vigente y no fue revocado', async () => {
    const token = 'refresh-valido';
    const sesion = {
      id: 'sesion-uno', usuarioId: 1, portal: 'MOVIL' as const, revocada: false,
      expiraEn: new Date(ahora.getTime() + 60_000), version: 0,
      ultimaActividadEn: new Date(ahora.getTime() - 1_800_000),
      refreshHash: createHash('sha256').update(token).digest('hex'),
    };
    const sesiones = { findOne: jest.fn().mockResolvedValue(sesion), save: jest.fn().mockResolvedValue(undefined) };
    const usuarios = { findOne: jest.fn().mockResolvedValue(usuario) };
    const alumnos = { findOne: jest.fn().mockResolvedValue({ id: 1 }) };
    const repositorio = (modelo: unknown) => modelo === Sesion ? sesiones : modelo === Usuario ? usuarios : modelo === Alumno ? alumnos : {};
    const source = {
      transaction: jest.fn(async (accion: (manager: { getRepository: typeof repositorio }) => Promise<unknown>) => accion({ getRepository: repositorio })),
      getRepository: jest.fn(repositorio),
    };
    const jwt = { verify: jest.fn(() => ({ sub: 1, sid: sesion.id, kind: 'REFRESH', portal: 'MOVIL' })), sign: jest.fn(() => 'token-nuevo') };
    const auth = new AuthService(usuarios as never, {} as never, {} as never, jwt as never,
      {} as never, {} as never, source as never, sinSegundoFactor);
    await expect(auth.refresh(token, 'MOVIL')).resolves.toMatchObject({ accessToken: 'token-nuevo' });
    expect(sesiones.save).toHaveBeenCalledWith(expect.objectContaining({ revocada: false }));
  });

  it('acepta latidos explícitos autorizados y rechaza sesiones vencidas de forma atómica', async () => {
    const ejecutar = jest.fn().mockResolvedValueOnce({ affected: 1 }).mockResolvedValueOnce({ affected: 0 });
    const builder = {
      update: jest.fn().mockReturnThis(), set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(),
      execute: ejecutar,
    };
    const { auth } = servicioConRepo({ createQueryBuilder: () => builder });
    await expect(auth.registrarActividad(payload)).resolves.toEqual({ mensaje: 'Actividad registrada' });
    expect(builder.andWhere).toHaveBeenCalledWith(
      'ultima_actividad_en > :umbral AND ultima_actividad_en <= :ahora',
      expect.objectContaining({ umbral: new Date(ahora.getTime() - 1_800_000) }),
    );
    await expect(auth.registrarActividad(payload)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('registra actividad móvil sin exigir una señal en los últimos 30 minutos', async () => {
    const builder = {
      update: jest.fn().mockReturnThis(), set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const { auth } = servicioConRepo({ createQueryBuilder: () => builder });
    await expect(auth.registrarActividad({ ...payload, portal: 'MOVIL' })).resolves.toEqual({ mensaje: 'Actividad registrada' });
    expect(builder.andWhere).not.toHaveBeenCalledWith(
      expect.stringContaining('ultima_actividad_en > :umbral'), expect.anything(),
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      'expira_en > :ahora AND version = :version', expect.anything(),
    );
  });
});
