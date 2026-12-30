import { AsyncLocalStorage } from 'async_hooks';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { DataSource, EntityManager } from 'typeorm';
import { AuthService } from '../../src/auth/auth.service';
import { Usuario } from '../../src/entities';
import { ContextoIntegracion, conSesion } from './contexto';

const enTransaccion = new AsyncLocalStorage<true>();
const conexionesAnidadas = new Set<string>();

/**
 * Una transacción que pide otra conexión al pool puede bloquear toda la API: si todas las conexiones
 * están en transacciones que esperan una más, ninguna termina. Se registra durante la suite completa.
 */
export function vigilarConexiones(): void {
  const transaccion = EntityManager.prototype.transaction;
  const crearRunner = DataSource.prototype.createQueryRunner;

  // Se parchea el prototipo, no con `jest.spyOn`: otros casos restauran todos los espías.
  beforeAll(() => {
    EntityManager.prototype.transaction = function (this: EntityManager, ...args: unknown[]) {
      // `DataSource.transaction` siempre envía dos argumentos: la operación puede no ser el último.
      const envueltos = args.map((arg) => typeof arg === 'function'
        ? (manager: EntityManager) => enTransaccion.run(true, () => arg(manager)) : arg);
      return Reflect.apply(transaccion, this, envueltos);
    } as typeof transaccion;
    DataSource.prototype.createQueryRunner = function (this: DataSource, modo) {
      if (enTransaccion.getStore()) conexionesAnidadas.add(origen());
      return crearRunner.call(this, modo);
    };
  });
  afterAll(() => {
    EntityManager.prototype.transaction = transaccion;
    DataSource.prototype.createQueryRunner = crearRunner;
  });
}

function origen(): string {
  const limite = Error.stackTraceLimit;
  Error.stackTraceLimit = 40;
  const pila = new Error().stack ?? '';
  Error.stackTraceLimit = limite;
  const propias = pila.split('\n').filter((linea) => /[\\/]backend[\\/]src[\\/]/.test(linea) && !linea.includes('node_modules'));
  return propias.slice(0, 2).map((linea) => linea.trim()).join(' <- ') || pila;
}

export function registrarConcurrencia(ctx: ContextoIntegracion): void {
  it('renueva más sesiones simultáneas que conexiones tiene el pool', async () => {
    const { email } = await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id: ctx.alumnoUsuarioId });
    await ctx.emitirToken(email);
    const password = ctx.passwords.get(email!) ?? 'Integracion_Segura_42!';
    const auth = ctx.app.get(AuthService);
    const sesiones: { refreshToken: string }[] = [];
    for (let i = 0; i < 25; i++) sesiones.push(await conSesion(auth.login(email!, password, 'MOVIL')));
    const renovadas = await Promise.all(sesiones.map((sesion) => auth.refresh(sesion.refreshToken, 'MOVIL')));
    expect(new Set(renovadas.map((r) => r.refreshToken)).size).toBe(25);
  });
}

/** Debe registrarse al final para cubrir todos los recorridos anteriores. */
export function registrarConexionesAnidadas(): void {
  it('ninguna transacción pide una segunda conexión al pool', () => {
    expect([...conexionesAnidadas]).toEqual([]);
  });
}
