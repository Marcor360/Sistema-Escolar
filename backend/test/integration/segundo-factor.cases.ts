import { expect, it } from '@jest/globals';
import * as bcrypt from 'bcryptjs';
import { SegundoFactorService } from '../../src/auth/segundo-factor.service';
import { codigoTotp, pasoDe } from '../../src/auth/totp';
import { CodigoRecuperacion, Rol, SegundoFactor, Usuario } from '../../src/entities';
import { ContextoIntegracion } from './contexto';

const PASSWORD = 'Integracion_Segura_42!';
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodificar(secreto: string): Buffer {
  const bits = [...secreto].map((letra) => ALFABETO.indexOf(letra).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
}

export function registrarSegundoFactor(ctx: ContextoIntegracion) {
  const crearCuenta = async (nombre: string) => {
    const usuarios = ctx.dataSource.getRepository(Usuario);
    const rol = await ctx.dataSource.getRepository(Rol).findOneByOrFail({ clave: 'FINANZAS' });
    return usuarios.save(usuarios.create({
      email: `${nombre}_${ctx.sufijo}@example.invalid`, passwordHash: await bcrypt.hash(PASSWORD, 4),
      nombre: 'Doble', apellidoPaterno: 'Factor', activo: true, roles: [rol],
    }));
  };
  const entrar = (cuenta: Usuario) => ctx.api('/auth/login', { method: 'POST', body: { email: cuenta.email, password: PASSWORD } });
  const verificar = (desafio: string, codigo: string) => ctx.api('/auth/login/verificacion', { method: 'POST', body: { desafio, codigo } });
  const factor = (token: string, accion: string, body: object) => ctx.api(`/auth/segundo-factor/${accion}`, { method: 'POST', token, body });
  // Cada código sirve una vez: olvidar el último intervalo evita esperar 30 segundos entre pasos.
  const codigoNuevo = async (cuenta: Usuario, secreto: Buffer) => {
    await ctx.dataSource.getRepository(SegundoFactor).update({ usuarioId: cuenta.id }, { ultimoPaso: 0 });
    return codigoTotp(secreto, pasoDe(Date.now()));
  };
  const activar = async (cuenta: Usuario) => {
    const token = (await entrar(cuenta)).data.accessToken as string;
    const inicio = await factor(token, 'iniciar', { password: PASSWORD });
    expect(inicio.response.status).toBe(200);
    const secreto = decodificar(inicio.data.secreto);
    const activacion = await factor(token, 'activar', { codigo: await codigoNuevo(cuenta, secreto) });
    expect(activacion.response.status).toBe(200);
    return { token, secreto, codigos: activacion.data.codigos as string[] };
  };

  it('segundo factor: pide el código, no lo repite y acepta cada código de recuperación una vez', async () => {
    const cuenta = await crearCuenta('mfa');
    const otraSesion = (await entrar(cuenta)).data.accessToken as string;
    const { token, secreto, codigos } = await activar(cuenta);
    expect(new Set(codigos).size).toBe(10);
    expect((await ctx.api('/auth/me', { token })).response.status).toBe(200);
    expect((await ctx.api('/auth/me', { token: otraSesion })).response.status).toBe(401);

    const guardado = await ctx.dataSource.getRepository(SegundoFactor).findOneByOrFail({ usuarioId: cuenta.id });
    expect(Buffer.from(guardado.secreto, 'base64').includes(secreto)).toBe(false);
    const huellas = await ctx.dataSource.getRepository(CodigoRecuperacion).findBy({ usuarioId: cuenta.id });
    expect(huellas.map((h) => h.huella)).not.toContain(codigos[0]);

    const login = await entrar(cuenta);
    expect(login.data).toEqual({ segundoFactorRequerido: true, desafio: expect.any(String) });
    const { desafio } = login.data;
    expect((await ctx.api('/auth/me', { token: desafio })).response.status).toBe(401);
    expect((await verificar(token, await codigoNuevo(cuenta, secreto))).response.status).toBe(401);

    const codigo = await codigoNuevo(cuenta, secreto);
    const simultaneas = await Promise.all([verificar(desafio, codigo), verificar(desafio, codigo)]);
    expect(simultaneas.map((r) => r.response.status).sort()).toEqual([201, 403]);
    const acceso = simultaneas.find((r) => r.response.status === 201)!;
    expect((await ctx.api('/auth/me', { token: acceso.data.accessToken })).response.status).toBe(200);

    expect((await verificar(desafio, codigos[0].toLowerCase())).response.status).toBe(201);
    expect((await verificar(desafio, codigos[0])).response.status).toBe(403);
    expect((await ctx.api('/auth/segundo-factor', { token })).data).toEqual({
      disponible: true, obligatorio: false, activo: true, codigosRestantes: 9,
    });
  });

  it('segundo factor: bloquea tras cinco códigos incorrectos, incluso con uno correcto', async () => {
    const cuenta = await crearCuenta('mfabloqueo');
    const { secreto } = await activar(cuenta);
    const { desafio } = (await entrar(cuenta)).data;
    const estados: number[] = [];
    for (let i = 0; i < 5; i++) estados.push((await verificar(desafio, 'AAAAA-AAAAA')).response.status);
    expect(estados).toEqual([403, 403, 403, 403, 429]);
    expect((await verificar(desafio, await codigoNuevo(cuenta, secreto))).response.status).toBe(429);
  });

  it('segundo factor: exige contraseña y código para desactivarlo; solo otro SUPERADMIN lo retira', async () => {
    const cuenta = await crearCuenta('mfabaja');
    const { token, secreto } = await activar(cuenta);
    expect((await factor(token, 'iniciar', { password: PASSWORD })).response.status).toBe(409);
    expect((await factor(token, 'desactivar', { password: 'Incorrecta_1', codigo: await codigoNuevo(cuenta, secreto) })).response.status).toBe(403);
    expect((await factor(token, 'desactivar', { password: PASSWORD, codigo: await codigoNuevo(cuenta, secreto) })).response.status).toBe(200);
    expect((await entrar(cuenta)).data.accessToken).toEqual(expect.any(String));

    const nuevo = await activar(cuenta);
    const retirar = (tokenActor: string) => ctx.api(`/usuarios/${cuenta.id}/segundo-factor`, { method: 'DELETE', token: tokenActor });
    const correo = async (id: number) => (await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id })).email;
    expect((await retirar(await ctx.emitirToken(await correo(ctx.adminId)))).response.status).toBe(403);
    expect((await retirar(await ctx.emitirToken(await correo(ctx.superadminId)))).response.status).toBe(200);
    expect((await ctx.api('/auth/me', { token: nuevo.token })).response.status).toBe(401);
    expect((await entrar(cuenta)).data.accessToken).toEqual(expect.any(String));
  });

  it('segundo factor: un rol obligado no usa el sistema hasta activarlo', async () => {
    const cuenta = await crearCuenta('mfaobligado');
    const config: { rolesObligatorios: string[] } = Reflect.get(ctx.app.get(SegundoFactorService), 'config');
    const anteriores = config.rolesObligatorios;
    config.rolesObligatorios = ['FINANZAS'];
    try {
      const login = await entrar(cuenta);
      expect(login.data.usuario.segundoFactorPendiente).toBe(true);
      expect((await ctx.api('/finanzas/conceptos', { token: login.data.accessToken })).response.status).toBe(403);
      const { token } = await activar(cuenta);
      expect((await ctx.api('/finanzas/conceptos', { token })).response.status).toBe(200);
    } finally { config.rolesObligatorios = anteriores; }
  });
}
