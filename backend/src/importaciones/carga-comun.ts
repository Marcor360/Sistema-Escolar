import { BadRequestException, ConflictException, ForbiddenException, HttpException, NotFoundException } from '@nestjs/common';
import { ClassConstructor, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { EntityManager, EntityTarget, FindOptionsWhere, In, ObjectLiteral } from 'typeorm';
import { JwtUser } from '../common/current-user.decorator';
import type { CargosService } from '../finanzas/cargos.service';

export type Fila = Record<string, string>;
export interface Incidencia { fila: number; mensaje: string }
export interface Evaluacion<T> { validas: T[]; errores: Incidencia[]; duplicados: Incidencia[] }

/** El alcance se resuelve antes de abrir la transacción para no pedir otra conexión al pool. */
export interface ContextoCarga {
  manager: EntityManager;
  filas: Fila[];
  user: JwtUser;
  permitidos: number[] | null;
  bloquear: boolean;
  cargos: CargosService;
}

export interface CargaLote<T> {
  rol: 'ADMINISTRATIVO' | 'FINANZAS';
  columnas: string[];
  regla: string;
  evaluar(ctx: ContextoCarga): Promise<Evaluacion<T>>;
  guardar(ctx: ContextoCarga, validas: T[]): Promise<void>;
}

/** Fila que ya existe: se omite y se informa, sin bloquear el resto del archivo. */
export class RegistroDuplicado extends ConflictException {}

export async function evaluarFilas<T>(filas: Fila[], columnas: string[], revisar: (fila: Fila) => Promise<T>): Promise<Evaluacion<T>> {
  const resultado: Evaluacion<T> = { validas: [], errores: [], duplicados: [] };
  for (const [indice, fila] of filas.entries()) {
    try {
      if (Object.keys(fila).some((c) => !columnas.includes(c))) throw new BadRequestException('Hay columnas no admitidas; descarga la plantilla');
      resultado.validas.push(await revisar(fila));
    } catch (e) {
      if (!(e instanceof HttpException)) throw e;
      (e instanceof RegistroDuplicado ? resultado.duplicados : resultado.errores).push({ fila: indice + 2, mensaje: e.message });
    }
  }
  return resultado;
}

export async function validarDto<D extends object>(dto: ClassConstructor<D>, valores: object): Promise<D> {
  const datos = plainToInstance(dto, Object.fromEntries(Object.entries(valores).filter(([, v]) => v !== '' && v !== undefined)));
  const errores = await validate(datos, { whitelist: true, forbidNonWhitelisted: true });
  if (errores.length) throw new BadRequestException('Campos inválidos: ' + errores.map((e) => e.property).join(', '));
  return datos;
}

/** Registra las claves del archivo y rechaza las que ya están guardadas o se repiten. */
export function controlDuplicados(existentes: Iterable<string>) {
  const guardadas = new Set(existentes), vistas = new Set<string>();
  return (...claves: string[]) => {
    if (claves.some((c) => guardadas.has(c))) throw new RegistroDuplicado('Ya registrado: se omite sin modificarlo');
    if (claves.some((c) => vistas.has(c))) throw new RegistroDuplicado('Repetido en el archivo: se omite');
    claves.forEach((c) => vistas.add(c));
  };
}

export const claveDe = (...partes: unknown[]) => JSON.stringify(partes.map((p) => typeof p === 'string' ? p.trim().toUpperCase() : p ?? null));
export const textos = (filas: Fila[], campo: string) => [...new Set(filas.map((f) => (f[campo] ?? '').trim().toUpperCase()).filter(Boolean))];
export const ids = (filas: Fila[], campo: string) =>
  [...new Set(filas.map((f) => Number(f[campo])).filter((n) => Number.isSafeInteger(n) && n > 0))].sort((a, b) => a - b);

/** Consulta por id en orden fijo, para que dos cargas simultáneas bloqueen en la misma secuencia. */
export async function porId<E extends ObjectLiteral & { id: number }>(ctx: Pick<ContextoCarga, 'manager' | 'bloquear'>, entidad: EntityTarget<E>, valores: number[]) {
  if (!valores.length) return new Map<number, E>();
  const registros = await ctx.manager.getRepository(entidad).find({
    where: { id: In(valores) } as unknown as FindOptionsWhere<E>, order: { id: 'ASC' } as never, loadEagerRelations: false,
    ...(ctx.bloquear ? { lock: { mode: 'pessimistic_write' as const } } : {}),
  });
  return new Map(registros.map((r) => [r.id, r]));
}

export function exigirAlcance(permitidos: number[] | null, plantelId: number) {
  if (permitidos !== null && !permitidos.includes(plantelId)) throw new ForbiddenException('El plantel solicitado está fuera de tu alcance');
}

export function exigir<T>(valor: T | null | undefined, mensaje: string): T {
  if (valor === null || valor === undefined) throw new NotFoundException(mensaje);
  return valor;
}

/** Admite 1500, 1500.50, 1,500.50 y $1,500.50; cualquier otra forma se rechaza. */
export function importe(texto: string | undefined): number | undefined {
  const valor = (texto ?? '').trim();
  if (!valor) return undefined;
  return /^\$?\s?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(valor) ? Number(valor.replace(/[$,\s]/g, '')) : NaN;
}

export async function enTandas<T>(filas: T[], insertar: (tanda: T[]) => Promise<unknown>) {
  for (let i = 0; i < filas.length; i += 100) await insertar(filas.slice(i, i + 100));
}
