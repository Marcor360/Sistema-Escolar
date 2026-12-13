import { PreferenciaNotificacion } from '../entities/preferencia-notificacion.entity';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import axios from 'axios';
import { PushService } from './push.service';
import { PushEnvio } from '../entities/push-envio.entity';
import { PushDispositivo } from '../entities/push-dispositivo.entity';
import { Sesion } from '../entities/sesion.entity';
import { Usuario } from '../entities/usuario.entity';
import { Notificacion } from '../entities/notificacion.entity';
import { JwtUser } from '../common/current-user.decorator';
jest.mock('axios');
const post = jest.mocked(axios.post);
const user: JwtUser = { sub: 1, email: 'a@example.invalid', nombre: 'Alumno', roles: ['ALUMNO'], sid: 'sesion' };
function entorno({ revocada = false, habilitado = true, inactiva = false, pendiente = false, push = true, portal = 'MOVIL' as 'MOVIL' | 'WEB' } = {}) {
  const envio = {
    id: 8,
    dispositivoId: 2,
    notificacionId: 5,
    estado: 'PENDIENTE',
    intentos: 0,
    proximoIntento: new Date(0),
  };
  const envios = {
    find: jest.fn().mockResolvedValueOnce([envio]).mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(envio),
    save: jest.fn(async (e: unknown) => e),
    update: jest.fn(),
    insert: jest.fn(),
  };
  const dispositivos = {
    findOneBy: jest
      .fn()
      .mockResolvedValue({ id: 2, usuarioId: 1, sesionId: 'sesion', token: 'ExponentPushToken[abc]' }),
    findOne: jest.fn().mockResolvedValue({ id: 2, usuarioId: 99 }),
    update: jest.fn(),
    create: jest.fn(() => ({})),
    save: jest.fn(),
  };
  const sesiones = {
    findOneBy: jest
      .fn()
      .mockResolvedValue(
        revocada
          ? null
          : {
              version: 3,
              portal,
              expiraEn: new Date(Date.now() + 60000),
              ultimaActividadEn: new Date(Date.now() - (inactiva ? 31 : 2) * 60_000),
            },
      ),
  };
  const usuarios = { findOneBy: jest.fn().mockResolvedValue({ sessionVersion: 3, activacionPendiente: pendiente }) };
  const notificaciones = {
    findOneBy: jest
      .fn()
      .mockResolvedValue({ id: 5, usuarioId: 1, titulo: 'Calificación privada', mensaje: 'Dato privado' }),
  };
  const repos = new Map<unknown, unknown>([
    [PushEnvio, envios],
    [PushDispositivo, dispositivos],
    [Sesion, sesiones],
    [Usuario, usuarios],
    [Notificacion, notificaciones],
    [PreferenciaNotificacion, { findOneBy: jest.fn().mockResolvedValue({ push }) }],
  ]);
  const manager = { getRepository: (target: unknown) => repos.get(target) } as unknown as EntityManager;
  const ds = {
    getRepository: manager.getRepository,
    transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
  } as unknown as DataSource;
  const config = { get: (k: string) => (k === 'PUSH_ENABLED' ? String(habilitado) : undefined) } as ConfigService;
  return { service: new PushService(ds, config), envios, dispositivos, envio };
}
beforeEach(() => post.mockReset());
it('no envía cuando push está deshabilitado', async () => {
  const { service, envios } = entorno({ habilitado: false });
  await service.procesar();
  expect(envios.find).not.toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
});
it('omite una sesión revocada sin contactar al proveedor', async () => {
  const { service, envios } = entorno({ revocada: true });
  await service.procesar();
  expect(envios.update).toHaveBeenCalledWith(8, { estado: 'OMITIDO', error: 'SESION_INACTIVA' });
  expect(post).not.toHaveBeenCalled();
});
it('no emite push de una sesión WEB inactiva', async () => {
  const { service, envios } = entorno({ inactiva: true, portal: 'WEB' });
  await service.procesar();
  expect(envios.update).toHaveBeenCalledWith(8, { estado: 'OMITIDO', error: 'SESION_INACTIVA' });
  expect(post).not.toHaveBeenCalled();
});
it('mantiene avisos genéricos para una sesión móvil vigente tras 30 minutos sin uso', async () => {
  post.mockResolvedValue({ data: { data: { status: 'ok', id: 'ticket' } } });
  const { service, envios } = entorno({ inactiva: true });
  await service.procesar();
  expect(post).toHaveBeenCalledTimes(1);
  expect(post.mock.calls[0][1]).toMatchObject({ body: 'Tienes una nueva notificación. Abre la app para consultarla.' });
  expect(envios.update).toHaveBeenCalledWith(8, expect.objectContaining({ estado: 'ACEPTADO' }));
});
it('envía aviso genérico sin notas ni calificaciones; guarda ticket', async () => {
  post.mockResolvedValue({ data: { data: { status: 'ok', id: 'ticket' } } });
  const { service, envios } = entorno();
  await service.procesar();
  const payload = post.mock.calls[0][1];
  expect(JSON.stringify(payload)).not.toMatch(/privad|Calificación/);
  expect(payload).toMatchObject({ data: { notificacionId: 5 } });
  expect(envios.update).toHaveBeenCalledWith(8, expect.objectContaining({ estado: 'ACEPTADO', ticketId: 'ticket' }));
});
it('desactiva token no registrado y conserva fallo controlado', async () => {
  post.mockResolvedValue({ data: { data: { status: 'error', details: { error: 'DeviceNotRegistered' } } } });
  const { service, dispositivos, envios } = entorno();
  await service.procesar();
  expect(dispositivos.update).toHaveBeenCalledWith(2, { activo: false });
  expect(envios.update).toHaveBeenCalledWith(8, { estado: 'ERROR', error: 'DEVICE_NOT_REGISTERED' });
});
it('reintenta fallo de red y agota el límite sin enviar otra vez', async () => {
  post.mockRejectedValue(new Error('timeout'));
  const { service, envios, envio } = entorno();
  await service.procesar();
  expect(envios.update).toHaveBeenCalledWith(
    8,
    expect.objectContaining({ estado: 'PENDIENTE', error: 'PROVEEDOR_NO_DISPONIBLE' }),
  );
  envio.estado = 'PENDIENTE';
  envio.intentos = 3;
  envio.proximoIntento = new Date(0);
  envios.find.mockResolvedValueOnce([envio]);
  await service.procesar();
  expect(post).toHaveBeenCalledTimes(1);
  expect(envios.update).toHaveBeenCalledWith(8, { estado: 'ERROR', error: 'REINTENTOS_AGOTADOS' });
});
it('vincula token existente a la cuenta y sesión actuales', async () => {
  const { service, dispositivos } = entorno();
  await service.registrar({ instalacionId: 'instalacion', token: 'ExponentPushToken[abc]' }, user);
  expect(dispositivos.save).toHaveBeenCalledWith(
    expect.objectContaining({ usuarioId: 1, sesionId: 'sesion', activo: true }),
  );
  await service.retirar('instalacion', user);
  expect(dispositivos.update).toHaveBeenCalledWith({ usuarioId: 1, instalacionId: 'instalacion' }, { activo: false });
});

it('omite push de cuentas pendientes de activación aunque la sesión anterior sea reciente', async () => {
  const { service, envios } = entorno({ pendiente: true });
  await service.procesar();
  expect(envios.update).toHaveBeenCalledWith(8, { estado: 'OMITIDO', error: 'SESION_INACTIVA' });
  expect(post).not.toHaveBeenCalled();
});

it('respeta la preferencia de push antes de transmitir avisos ya encolados', async () => {
  const { service, envios } = entorno({ push: false });
  await service.procesar();
  expect(post).not.toHaveBeenCalled();
  expect(envios.update).toHaveBeenCalledWith(8, { estado: 'OMITIDO', error: 'PREFERENCIA_USUARIO' });
});
