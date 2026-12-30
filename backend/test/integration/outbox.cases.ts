import { it, expect, jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { ConfiguracionService } from '../../src/configuracion/configuracion.service';
import { createHash, randomUUID } from 'crypto';
import { In } from 'typeorm';
import { CorreoAccesoOutboxService } from '../../src/auth/correo-acceso-outbox.service';
import { ActivacionService } from '../../src/auth/activacion.service';
import { AuthService } from '../../src/auth/auth.service';
import { AuthCorreoEventosService } from '../../src/auth/auth-correo-eventos.service';
import { NotificacionesService } from '../../src/notificaciones/notificaciones.service';
import { ActivacionToken, AuthCorreoEvento, AuthCorreoOutbox, BitacoraActividad, DispositivoAcceso, PasswordResetToken, Sesion, Usuario, UsuarioPlantel } from '../../src/entities';
import { ContextoIntegracion, conSesion } from './contexto';

export function registrarOutbox(ctx: ContextoIntegracion) {
  const nuevo = async (clave: string, pendiente = true) => {
    const root = await ctx.dataSource.getRepository(Usuario).findOne({ where: { id: ctx.superadminId }, select: { id: true, passwordHash: true } });
    return ctx.dataSource.getRepository(Usuario).save({ email: `outbox_${clave}_${ctx.sufijo}@example.invalid`, nombre: 'Outbox', apellidoPaterno: 'Prueba', activo: true, activacionPendiente: pendiente, passwordHash: root!.passwordHash, sessionVersion: 0 });
  };
  const reiniciar = () => new CorreoAccesoOutboxService(ctx.dataSource, ctx.app.get(NotificacionesService), ctx.app.get(ConfigService), ctx.app.get(ConfiguracionService));
  const repo = () => ctx.dataSource.getRepository(AuthCorreoOutbox);
  const drenar = () => ctx.app.get(CorreoAccesoOutboxService).procesar();
  const anticipar = async (id: string) => repo().update(id, { proximoIntento: new Date(Date.now() - 1000) });
  // Otros flujos dejan reintentos sintéticos que pueden vencer durante estos casos.
  // Drenarlos antes evita depender del reloj, del orden y de la velocidad del motor.
  const drenarPrevios = async () => {
    const previos = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockResolvedValue({ simulado: false });
    try {
      await repo().update({ estado: 'PENDIENTE' }, { proximoIntento: new Date(Date.now() - 1000) });
      while (await reiniciar().procesar()) { /* Solo fixtures de la base aislada. */ }
    } finally { previos.mockRestore(); }
  };

  it('avisos: finaliza el último intento abandonado sin robar leases vigentes y recupera el penúltimo', async () => {
    const usuario = await nuevo('lease_eventos', false);
    const eventos = ctx.dataSource.getRepository(AuthCorreoEvento);
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    const vencida = new Date('2010-01-01T00:00:00Z');
    const vigente = new Date(Date.now() + 120_000);
    await eventos.save(ids.map((id, i) => ({
      id, usuarioId: usuario.id, tipo: 'CAMBIO_PASSWORD' as const, estado: 'PROCESANDO' as const,
      intentos: i === 2 ? 4 : 5, proximoIntento: vencida,
      leaseHasta: i === 1 ? vigente : vencida, claim: id,
    })));
    const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockResolvedValue({ simulado: false });
    try {
      await ctx.app.get(AuthCorreoEventosService).procesar();
      expect(await eventos.findOneByOrFail({ id: ids[0] })).toMatchObject({ estado: 'FALLIDO', intentos: 5, claim: null, leaseHasta: null });
      expect(await eventos.findOneByOrFail({ id: ids[1] })).toMatchObject({ estado: 'PROCESANDO', intentos: 5, claim: ids[1] });
      expect(await eventos.findOneByOrFail({ id: ids[2] })).toMatchObject({ estado: 'ENVIADO', intentos: 5, claim: null });
      expect(correo.mock.calls.filter(([destino]) => destino === usuario.email)).toHaveLength(1);
    } finally { correo.mockRestore(); }
  });

  it('avisa sobre dos dispositivos distintos y deduplica el primer acceso concurrente', async () => {
    const usuarios = ctx.dataSource.getRepository(Usuario);
    const root = await usuarios.findOneByOrFail({ id: ctx.superadminId });
    const cuenta = await nuevo('dispositivos', false);
    await usuarios.save({ id: cuenta.id, roles: root.roles });
    const auth = ctx.app.get(AuthService);
    const eventos = ctx.dataSource.getRepository(AuthCorreoEvento);
    const avisos = ctx.app.get(AuthCorreoEventosService);
    const idAnterior = randomUUID();
    const dispositivo = randomUUID();
    const password = ctx.passwords.get(root.email!) ?? 'Integracion_Segura_42!';
    const iniciar = (id: string) => conSesion(auth.login(cuenta.email!, password, 'WEB', undefined, 'Chrome Windows', false, id));
    const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockResolvedValue({ simulado: false });
    try {
      await avisos.encolar(cuenta.id, 'INGRESO', idAnterior); // Cola sin huella de la versión anterior.
      const [primero] = await Promise.all([iniciar(dispositivo), iniciar(dispositivo)]);
      await auth.logout(primero.usuario);
      await iniciar(dispositivo);
      await ctx.dataSource.getRepository(Sesion).delete({ usuarioId: cuenta.id });
      await iniciar(dispositivo); // El borrado de sesiones vencidas no olvida el dispositivo.
      await iniciar(randomUUID());
      await avisos.procesar();
      expect(await eventos.findOneByOrFail({ id: idAnterior })).toMatchObject({ estado: 'FALLIDO' });
      const enviados = await eventos.findBy({ usuarioId: cuenta.id, tipo: 'INGRESO', estado: 'ENVIADO' });
      expect(enviados).toHaveLength(2);
      const dispositivos = ctx.dataSource.getRepository(DispositivoAcceso);
      const reconocidos = await dispositivos.findBy({ primerEventoId: In(enviados.map(e => e.id)) });
      expect(new Set(reconocidos.map(d => d.huella)).size).toBe(2);
      expect(correo.mock.calls.filter(([destino, asunto]) =>
        destino === cuenta.email && asunto.startsWith('Nuevo dispositivo'))).toHaveLength(2);
    } finally { correo.mockRestore(); }
  });

  it('outbox: 110 solicitudes concurrentes se confirman y coalescen sin SMTP ni pérdida por reinicio', async () => {
    await drenarPrevios();
    const usuario = await nuevo('coalescer');
    const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockResolvedValue({ simulado: false });
    try {
      // Lotes acotados para no agotar el pool de la base de integración.
      for (let i = 0; i < 11; i++) await Promise.all(Array.from({ length: 10 }, () => ctx.app.get(ActivacionService).solicitar(usuario.email)));
      expect(await repo().countBy({ usuarioId: usuario.id })).toBe(1);
      expect(correo).not.toHaveBeenCalled();
      const trabajo = await repo().findOneByOrFail({ usuarioId: usuario.id });
      expect(trabajo.tokenHash).toBeNull();
      expect(await reiniciar().procesar()).toBeGreaterThanOrEqual(1);
      expect(correo).toHaveBeenCalledTimes(1);
      expect((await repo().findOneByOrFail({ id: trabajo.id })).estado).toBe('ACEPTADO');
    } finally { correo.mockRestore(); }
  });

  it('outbox: avisa al plantel una sola vez al día por cuenta aunque se repita la recuperación', async () => {
    const usuario = await nuevo('ayuda_plantel', false);
    await ctx.dataSource.getRepository(UsuarioPlantel).save({ usuarioId: usuario.id, plantelId: ctx.plantelId, activo: true });
    const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockResolvedValue({ simulado: false });
    const recuperar = async () => {
      correo.mockClear();
      await ctx.app.get(AuthService).forgotPassword(usuario.email!);
      await drenar();
      const asuntos = correo.mock.calls.map(([, asunto]) => asunto);
      return { codigos: asuntos.filter((a) => a.startsWith('Recuperación')).length, avisos: asuntos.filter((a) => a.startsWith('Apoyo de acceso')).length };
    };
    const permitirOtra = () => repo().update({ usuarioId: usuario.id }, { proximoIntento: new Date(Date.now() - 65_000) });
    const entregar = async (_destino: string, asunto: string) => {
      if (asunto.startsWith('Apoyo de acceso')) throw new Error('SMTP no disponible');
      return { simulado: false };
    };
    try {
      correo.mockImplementation(entregar);
      expect((await recuperar()).avisos).toBeGreaterThan(0); // Aviso intentado, no entregado.
      correo.mockImplementation(async () => ({ simulado: false }));
      await permitirOtra();
      const entregada = await recuperar();
      expect(entregada.codigos).toBe(1);
      expect(entregada.avisos).toBeGreaterThan(0);
      await permitirOtra();
      expect(await recuperar()).toEqual({ codigos: 1, avisos: 0 });
      await ctx.dataSource.getRepository(BitacoraActividad).update({ usuarioId: usuario.id, ruta: 'auth/aviso-plantel' }, { createdAt: new Date(Date.now() - 25 * 3_600_000) });
      await permitirOtra();
      expect((await recuperar()).avisos).toBeGreaterThan(0);
    } finally { correo.mockRestore(); }
  });

  for (const tipo of ['ACTIVACION', 'RECUPERACION'] as const) {
    it(`outbox: ${tipo} rota tras 60 segundos e invalida el código anterior con solicitudes concurrentes`, async () => {
      await drenarPrevios();
      const usuario = await nuevo('rotacion60_' + tipo, tipo === 'ACTIVACION');
      const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockResolvedValue({ simulado: false });
      const solicitar = () => tipo === 'ACTIVACION'
        ? ctx.app.get(ActivacionService).solicitar(usuario.email)
        : ctx.app.get(AuthService).forgotPassword(usuario.email);
      const tokens = () => tipo === 'ACTIVACION'
        ? ctx.dataSource.getRepository(ActivacionToken)
        : ctx.dataSource.getRepository(PasswordResetToken);
      const codigo = (html: string) => html.match(/<strong[^>]*>([a-f0-9]{32,64})<\/strong>/)![1];
      try {
        await solicitar();
        await drenar();
        const original = await repo().findOneByOrFail({ usuarioId: usuario.id });
        const codigoAnterior = codigo(correo.mock.calls[0][2]);
        expect(original.estado).toBe('ACEPTADO');
        await solicitar();
        expect(await repo().countBy({ usuarioId: usuario.id })).toBe(1);
        expect((await repo().findOneByOrFail({ id: original.id })).estado).toBe('ACEPTADO');
        await repo().update(original.id, { proximoIntento: new Date(Date.now() - 61_000) });
        await Promise.all(Array.from({ length: 5 }, solicitar));
        expect(await repo().countBy({ usuarioId: usuario.id })).toBe(2);
        expect((await repo().findOneByOrFail({ id: original.id })).estado).toBe('CANCELADO');
        // El código recibido deja de ser válido antes de enviar el reemplazo.
        expect(await tokens().countBy({ usuarioId: usuario.id, usado: false })).toBe(0);
        if (tipo === 'ACTIVACION') {
          await expect(ctx.app.get(ActivacionService).activar(codigoAnterior, 'Outbox_Rotada_42!')).rejects.toThrow();
        } else {
          await expect(ctx.app.get(AuthService).resetPassword(codigoAnterior, 'Outbox_Rotada_42!')).rejects.toThrow();
        }
        const reemplazo = await repo().findOneByOrFail({ usuarioId: usuario.id, estado: 'PENDIENTE' });
        expect(reemplazo.id).not.toBe(original.id);
        expect(reemplazo.tokenHash).toBeNull();
        await anticipar(reemplazo.id);
        await drenar();
        expect(correo).toHaveBeenCalledTimes(2);
        expect(codigo(correo.mock.calls[1][2])).not.toBe(codigoAnterior);
        const enviado = await repo().findOneByOrFail({ id: reemplazo.id });
        expect(enviado.estado).toBe('ACEPTADO');
        expect(enviado.tokenHash).not.toBe(original.tokenHash);
        expect(await tokens().countBy({ usuarioId: usuario.id, usado: false })).toBe(1);
      } finally { correo.mockRestore(); }
    });
  }

  it('outbox: fallo SMTP y reinicio conservan el mismo código, hash y Message-ID; dos workers no lo envían a la vez', async () => {
    await drenarPrevios();
    const usuario = await nuevo('reintento');
    await ctx.app.get(ActivacionService).solicitar(usuario.email);
    const trabajo = await repo().findOneByOrFail({ usuarioId: usuario.id });
    const intentos: { codigo: string; messageId?: string }[] = [];
    const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockImplementation(async (_to, _subject, html, messageId) => {
      intentos.push({ codigo: html.match(/<strong[^>]*>([a-f0-9]{64})<\/strong>/)![1], messageId });
      if (intentos.length === 1) throw new Error('SMTP fallo con datos que nunca deben persistirse');
      await new Promise<void>(r => setTimeout(r, 50));
      return { simulado: false };
    });
    try {
      await drenar();
      const fallo = await repo().findOneByOrFail({ id: trabajo.id });
      expect(fallo.estado).toBe('PENDIENTE');
      expect(fallo.intentos).toBe(1);
      expect(fallo.proximoIntento.getTime()).toBeGreaterThan(Date.now());
      expect(fallo.errorCodigo).toBe('ENVIO_NO_CONFIRMADO');
      expect(JSON.stringify(fallo)).not.toContain(intentos[0].codigo);
      expect((await ctx.dataSource.getRepository(ActivacionToken).findOneByOrFail({ usuarioId: usuario.id, usado: false })).token)
        .toBe(createHash('sha256').update(intentos[0].codigo).digest('hex'));
      await anticipar(trabajo.id);
      await Promise.all([reiniciar().procesar(), reiniciar().procesar()]);
      expect(intentos).toHaveLength(2);
      expect(intentos[1]).toEqual(intentos[0]);
      expect(intentos[0].messageId).toBe(`acceso-${trabajo.id}@example.invalid`);
      expect(await ctx.dataSource.getRepository(ActivacionToken).countBy({ usuarioId: usuario.id })).toBe(1);
      expect((await repo().findOneByOrFail({ id: trabajo.id })).estado).toBe('ACEPTADO');
      // Caída tras aceptación SMTP y antes de confirmar estado: lease vencido, mismo token en reentrega.
      await repo().update(trabajo.id, { estado: 'PROCESANDO', claim: 'claim-del-proceso-caido', leaseHasta: new Date(Date.now() - 1000), proximoIntento: new Date(Date.now() - 1000) });
      await reiniciar().procesar();
      expect(intentos).toHaveLength(3);
      expect(intentos[2]).toEqual(intentos[0]);
    } finally { correo.mockRestore(); }
  });

  it('outbox: no roba leases vigentes y cancela al cambiar versión, activar o deshabilitar la cuenta', async () => {
    await drenarPrevios();
    const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockResolvedValue({ simulado: false });
    try {
      const usuario = await nuevo('lease');
      await ctx.app.get(ActivacionService).solicitar(usuario.email);
      const trabajo = await repo().findOneByOrFail({ usuarioId: usuario.id });
      await repo().update(trabajo.id, { estado: 'PROCESANDO', claim: 'otro-worker', leaseHasta: new Date(Date.now() + 60000) });
      await reiniciar().procesar();
      expect(correo).not.toHaveBeenCalled();
      await ctx.dataSource.getRepository(Usuario).increment({ id: usuario.id }, 'sessionVersion', 1);
      await repo().update(trabajo.id, { leaseHasta: new Date(Date.now() - 1000) });
      await reiniciar().procesar();
      expect((await repo().findOneByOrFail({ id: trabajo.id })).estado).toBe('CANCELADO');
      for (const cambio of [{ activo: false }, { activacionPendiente: false }]) {
        const otro = await nuevo('cancelar' + Object.keys(cambio)[0]);
        await ctx.app.get(ActivacionService).solicitar(otro.email);
        await ctx.dataSource.getRepository(Usuario).update(otro.id, cambio);
        await drenar();
        expect((await repo().findOneByOrFail({ usuarioId: otro.id })).estado).toBe('CANCELADO');
      }
      expect(correo).not.toHaveBeenCalled();
    } finally { correo.mockRestore(); }
  });

  it('outbox: recuperación mantiene respuesta genérica, uso único y revocación de códigos anteriores', async () => {
    await drenarPrevios();
    const usuario = await nuevo('recuperar', false);
    const auth = ctx.app.get(AuthService);
    const original = 'codigo-anterior';
    await ctx.dataSource.getRepository(PasswordResetToken).save({ usuarioId: usuario.id, token: createHash('sha256').update(original).digest('hex'), expiraEn: new Date(Date.now() + 60000), usado: false });
    const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockResolvedValue({ simulado: false });
    try {
      const generica = await auth.forgotPassword('inexistente@example.invalid');
      expect(await auth.forgotPassword(usuario.email)).toEqual(generica);
      expect(correo).not.toHaveBeenCalled();
      await drenar();
      const codigo = correo.mock.calls[0][2].match(/<strong[^>]*>([a-f0-9]{32})<\/strong>/)![1];
      const hash = createHash('sha256').update(codigo).digest('hex');
      expect((await ctx.dataSource.getRepository(PasswordResetToken).findOneByOrFail({ usuarioId: usuario.id, usado: false })).token).toBe(hash);
      await expect(auth.resetPassword(original, 'Outbox_Recuperada_42!')).rejects.toThrow();
      await auth.resetPassword(codigo, 'Outbox_Recuperada_42!');
      await expect(auth.resetPassword(codigo, 'Outbox_Recuperada_43!')).rejects.toThrow();
      expect((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: usuario.id })).sessionVersion).toBe(1);
    } finally { correo.mockRestore(); }
  });

  it('outbox: SMTP lento no retiene locks ni impide commits de seguridad; el token ya está confirmado', async () => {
    await drenarPrevios();
    const usuario = await nuevo('sinlock');
    await ctx.app.get(ActivacionService).solicitar(usuario.email);
    let liberar!: () => void, empezo!: () => void;
    const bloqueado = new Promise<void>(r => { liberar = r; });
    const iniciado = new Promise<void>(r => { empezo = r; });
    const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockImplementation(async () => {
      empezo(); await bloqueado; return { simulado: false };
    });
    const proceso = drenar();
    try {
      await iniciado;
      expect(await ctx.dataSource.getRepository(ActivacionToken).countBy({ usuarioId: usuario.id, usado: false })).toBe(1);
      const transaccion = ctx.dataSource.transaction(async m => {
        const usuarios = m.getRepository(Usuario);
        const actual = await usuarios.findOne({ where: { id: usuario.id }, lock: { mode: 'pessimistic_write' } });
        await usuarios.update(actual!.id, { sessionVersion: 1 });
      });
      let timer: ReturnType<typeof setTimeout> | undefined;
      try { await Promise.race([transaccion, new Promise((_, rechazar) => { timer = setTimeout(() => rechazar(new Error('SMTP retuvo un lock de usuario')), 5000); })]); }
      finally { if (timer) clearTimeout(timer); }
    } finally { liberar(); await proceso; correo.mockRestore(); }
  });

  it('outbox: 112 solicitudes distintas sobreviven sin el antiguo tope de cien, en lotes de diez', async () => {
    await drenarPrevios();
    const usuarios: Usuario[] = [];
    for (let i = 0; i < 112; i++) {
      const usuario = await nuevo('lote' + i); usuarios.push(usuario);
      await ctx.app.get(ActivacionService).solicitar(usuario.email);
    }
    const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockResolvedValue({ simulado: false });
    try {
      expect(await reiniciar().procesar()).toBe(10);
      expect(correo).toHaveBeenCalledTimes(10);
      expect(await repo().countBy({ usuarioId: In(usuarios.map(u => u.id)), estado: 'PENDIENTE' })).toBe(102);
      let restantes = 102;
      while (restantes > 0) {
        const lote = await reiniciar().procesar();
        expect(lote).toBe(Math.min(10, restantes)); restantes -= lote;
      }
      expect(correo).toHaveBeenCalledTimes(112);
    } finally { correo.mockRestore(); }
  });

  it('outbox: seis fallos terminan sin reintentos infinitos; TTL y retención se aplican en DB', async () => {
    await drenarPrevios();
    const usuario = await nuevo('terminal');
    const correo = jest.spyOn(ctx.app.get(NotificacionesService), 'enviarEmail').mockResolvedValue({ simulado: true });
    try {
      await ctx.app.get(ActivacionService).solicitar(usuario.email);
      const trabajo = await repo().findOneByOrFail({ usuarioId: usuario.id });
      for (let i = 0; i < 6; i++) { await anticipar(trabajo.id); await reiniciar().procesar(); }
      const terminal = await repo().findOneByOrFail({ id: trabajo.id });
      expect(terminal.estado).toBe('FALLIDO'); expect(terminal.intentos).toBe(6);
      await anticipar(trabajo.id); await reiniciar().procesar(); expect(correo).toHaveBeenCalledTimes(6);
      const vencido = await nuevo('ttl');
      await ctx.app.get(ActivacionService).solicitar(vencido.email);
      await repo().update({ usuarioId: vencido.id }, { expiraEn: new Date(Date.now() - 1000) });
      await drenar(); expect((await repo().findOneByOrFail({ usuarioId: vencido.id })).estado).toBe('EXPIRADO');
      await repo().update({ usuarioId: vencido.id }, { expiraEn: new Date(Date.now() - 31 * 86400000) });
      await drenar(); expect(await repo().countBy({ usuarioId: vencido.id })).toBe(0);
      expect(correo).toHaveBeenCalledTimes(6);
    } finally { correo.mockRestore(); }
  });
}
