import { BadRequestException, ConflictException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { IsDateString, Matches } from 'class-validator';
import { In, Not } from 'typeorm';
import { Alumno, BitacoraFinanciera, Cargo, CicloEscolar, ConceptoPago, OrdenPago, Pago, Plantel } from '../entities';
import { ConceptoDto, CrearCargoDto, RegistrarPagoDto } from '../finanzas/finanzas.dto';
import {
  CargaLote, claveDe, ContextoCarga, controlDuplicados, enTandas, evaluarFilas, exigir, exigirAlcance, ids, importe, porId, textos, validarDto,
} from './carga-comun';

const REGLA = 'Los duplicados se omiten. Corrige todos los errores antes de confirmar: el archivo se guarda completo o no se guarda.';
/** Colegiaturas, recargos y descuentos tienen su propio flujo, igual que en el alta individual. */
export const TIPOS_CARGABLES = ['INSCRIPCION', 'OTRO'];
const TIPOS_CONCEPTO = [...TIPOS_CARGABLES, 'COLEGIATURA'];

const centavos = (n: number) => Math.round(n * 100);
const diaMexico = (fecha: Date) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(fecha);

function auditar(ctx: ContextoCarga, accion: string, entidad: string, registros: { id: number; plantelId: number | null; detalle: string }[]) {
  return enTandas(registros, (tanda) => ctx.manager.getRepository(BitacoraFinanciera).insert(tanda.map(({ id, plantelId, detalle }) => ({
    usuarioId: ctx.user.sub, plantelId, accion, entidad, entidadId: id, detalle: detalle.slice(0, 500),
  }))));
}

export const cargaConceptos: CargaLote<ConceptoDto> = {
  rol: 'FINANZAS', regla: REGLA,
  columnas: ['clave', 'nombre', 'tipo', 'montoBase', 'aplicaRecargo'],
  async evaluar(ctx) {
    const previos = await ctx.manager.getRepository(ConceptoPago).findBy({ clave: In(textos(ctx.filas, 'clave')) });
    const registrar = controlDuplicados(previos.map((c) => claveDe(c.clave)));
    return evaluarFilas(ctx.filas, this.columnas, async (fila) => {
      const recargo = (fila.aplicaRecargo ?? '').trim().toUpperCase();
      if (!['', 'SI', 'SÍ', 'NO'].includes(recargo)) throw new BadRequestException('aplicaRecargo debe ser SI o NO');
      const concepto = await validarDto(ConceptoDto, { ...fila, montoBase: importe(fila.montoBase) ?? 0, aplicaRecargo: recargo.startsWith('S') });
      if (!TIPOS_CONCEPTO.includes(concepto.tipo)) throw new BadRequestException(`El tipo debe ser ${TIPOS_CONCEPTO.join(', ')}`);
      registrar(claveDe(concepto.clave));
      return concepto;
    });
  },
  async guardar(ctx, validas) {
    const repo = ctx.manager.getRepository(ConceptoPago);
    const guardados = await repo.save(repo.create(validas), { chunk: 50 });
    await auditar(ctx, 'IMPORTAR_CONCEPTO', 'concepto', guardados.map((c) => ({ id: c.id, plantelId: null, detalle: `clave=${c.clave}` })));
  },
};

type CargoNuevo = Omit<CrearCargoDto, 'claveIdempotencia'> & { plantelId: number };

export const cargaCargos: CargaLote<CargoNuevo> = {
  rol: 'FINANZAS',
  regla: 'Crea cuentas por cobrar reales. Se omite un cargo si el alumno ya tiene otro con el mismo concepto, ciclo, periodo, descripción y vencimiento. Corrige todos los errores antes de confirmar.',
  columnas: ['matricula', 'conceptoClave', 'descripcion', 'monto', 'descuento', 'cicloId', 'periodo', 'fechaVencimiento'],
  async evaluar(ctx) {
    const { manager } = ctx;
    const ciclos = await porId({ manager, bloquear: false }, CicloEscolar, ids(ctx.filas, 'cicloId'));
    const alumnos = new Map((await manager.getRepository(Alumno).find({
      where: { matricula: In(textos(ctx.filas, 'matricula')) }, order: { id: 'ASC' }, loadEagerRelations: false,
      ...(ctx.bloquear ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    })).map((a) => [a.matricula.toUpperCase(), a]));
    const conceptos = new Map((await manager.getRepository(ConceptoPago).findBy({ clave: In(textos(ctx.filas, 'conceptoClave')) })).map((c) => [c.clave.toUpperCase(), c]));
    const previos = await manager.getRepository(Cargo).find({
      where: { alumnoId: In([...alumnos.values()].map((a) => a.id)), conceptoId: In([...conceptos.values()].map((c) => c.id)), estatus: Not('CANCELADO') },
      loadEagerRelations: false,
    });
    const unica = (c: Pick<Cargo, 'alumnoId' | 'conceptoId' | 'descripcion'> & { cicloId?: number | null; periodo?: string | null; fechaVencimiento?: string | null }) =>
      claveDe(c.alumnoId, c.conceptoId, c.cicloId, c.periodo, c.descripcion, c.fechaVencimiento);
    const registrar = controlDuplicados(previos.map(unica));
    return evaluarFilas(ctx.filas, this.columnas, async (fila) => {
      const alumno = exigir(alumnos.get((fila.matricula ?? '').trim().toUpperCase()), 'No existe un alumno con esa matrícula');
      exigirAlcance(ctx.permitidos, alumno.plantelId);
      const concepto = exigir(conceptos.get((fila.conceptoClave ?? '').trim().toUpperCase()), 'No existe un concepto con esa clave');
      if (!concepto.activo || !TIPOS_CARGABLES.includes(concepto.tipo)) throw new BadRequestException('Usa un concepto adicional activo: colegiaturas, descuentos y recargos tienen su propio flujo');
      const cargo = await validarDto(CrearCargoDto, {
        alumnoId: alumno.id, conceptoId: concepto.id, descripcion: fila.descripcion || concepto.nombre,
        monto: importe(fila.monto) ?? concepto.montoBase, descuento: importe(fila.descuento),
        cicloId: fila.cicloId ? Number(fila.cicloId) : undefined, periodo: fila.periodo, fechaVencimiento: fila.fechaVencimiento,
      });
      if ((cargo.descuento ?? 0) > cargo.monto) throw new BadRequestException('El descuento no puede exceder el monto');
      if (cargo.cicloId !== undefined && !ciclos.has(cargo.cicloId)) throw new ConflictException('Ciclo inexistente');
      registrar(unica(cargo));
      return { ...cargo, plantelId: alumno.plantelId };
    });
  },
  async guardar(ctx, validas) {
    const repo = ctx.manager.getRepository(Cargo);
    const guardados = await repo.save(validas.map((c) => repo.create(c)), { chunk: 50 });
    await auditar(ctx, 'IMPORTAR_CARGO', 'cargo', guardados.map((c) => ({ id: c.id, plantelId: c.plantelId, detalle: `${c.descripcion} $${c.monto}` })));
  },
};

export class PagoImportadoDto extends RegistrarPagoDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) fechaPago!: string;
}
type PagoNuevo = PagoImportadoDto & { plantelId: number };

export const cargaPagos: CargaLote<PagoNuevo> = {
  rol: 'FINANZAS',
  regla: 'Registra pagos confirmados y descuenta el saldo del cargo. Se omite un pago si el cargo ya tiene otro igual o con la misma referencia. Corrige todos los errores antes de confirmar.',
  columnas: ['cargoId', 'matricula', 'monto', 'metodo', 'fechaPago', 'referencia'],
  async evaluar(ctx) {
    const { manager } = ctx;
    const cargoIds = ids(ctx.filas, 'cargoId');
    // El pago individual bloquea primero el plantel y después el cargo.
    const contexto = await porId({ manager, bloquear: false }, Cargo, cargoIds);
    await porId(ctx, Plantel, [...new Set([...contexto.values()].map((c) => c.plantelId))].sort((a, b) => a - b));
    const cargos = await porId(ctx, Cargo, cargoIds);
    const alumnos = await porId({ manager, bloquear: false }, Alumno, [...new Set([...cargos.values()].map((c) => c.alumnoId))]);
    const reservados = new Set((await manager.getRepository(OrdenPago).find({
      where: { cargoId: In(cargoIds), estatus: In(['CREADA', 'PENDIENTE']) }, loadEagerRelations: false,
    })).map((o) => o.cargoId));
    const pagado = await ctx.cargos.pagadoPorCargo(cargoIds, manager);
    const saldos = new Map([...cargos.values()].map((c) => [c.id, centavos(ctx.cargos.totalDeCargo(c) - (pagado.get(c.id) ?? 0))]));
    const previos = await manager.getRepository(Pago).find({ where: { cargoId: In(cargoIds), estatus: 'CONFIRMADO' }, loadEagerRelations: false });
    const unica = (p: { cargoId: number | null; metodo: string; monto: number; referencia?: string | null }, fecha: string) =>
      p.referencia ? claveDe(p.cargoId, p.metodo, p.referencia) : claveDe(p.cargoId, p.metodo, centavos(p.monto), fecha, null);
    const registrar = controlDuplicados(previos.map((p) => unica(p, diaMexico(p.fechaPago))));
    const hoy = diaMexico(new Date());
    return evaluarFilas(ctx.filas, this.columnas, async (fila) => {
      const cargo = exigir(cargos.get(Number(fila.cargoId)), 'Cargo inexistente');
      exigirAlcance(ctx.permitidos, cargo.plantelId);
      if (alumnos.get(cargo.alumnoId)?.matricula.toUpperCase() !== (fila.matricula ?? '').trim().toUpperCase()) throw new BadRequestException('La matrícula no corresponde al cargo');
      const pago = await validarDto(PagoImportadoDto, {
        claveIdempotencia: randomUUID(), alumnoId: cargo.alumnoId, cargoId: cargo.id, monto: importe(fila.monto),
        metodo: fila.metodo, referencia: fila.referencia, fechaPago: fila.fechaPago,
      });
      if (pago.fechaPago > hoy) throw new BadRequestException('La fecha de pago no puede ser futura');
      if (pago.metodo === 'TRANSFERENCIA' && !pago.referencia) throw new BadRequestException('Las transferencias requieren referencia');
      if (cargo.estatus === 'CANCELADO') throw new ConflictException('No se puede pagar un cargo cancelado');
      registrar(unica(pago, pago.fechaPago));
      if (reservados.has(cargo.id)) throw new ConflictException('El cargo tiene un pago en línea pendiente; espera su resultado');
      const saldo = saldos.get(cargo.id)!;
      if (centavos(pago.monto) > saldo) throw new ConflictException(`El pago excede el saldo pendiente de $${(saldo / 100).toFixed(2)}`);
      saldos.set(cargo.id, saldo - centavos(pago.monto));
      return { ...pago, plantelId: cargo.plantelId };
    });
  },
  async guardar(ctx, validas) {
    const repo = ctx.manager.getRepository(Pago);
    const guardados = await repo.save(validas.map(({ fechaPago, ...pago }) => repo.create({
      ...pago, referencia: pago.referencia ?? null, estatus: 'CONFIRMADO', fechaPago: new Date(`${fechaPago}T12:00:00-06:00`), registradoPorId: ctx.user.sub,
    })), { chunk: 50 });
    for (const cargoId of new Set(validas.map((p) => p.cargoId))) await ctx.cargos.recalcularEstatus(cargoId, ctx.manager);
    await auditar(ctx, 'IMPORTAR_PAGO', 'pago', guardados.map((p) => ({ id: p.id, plantelId: p.plantelId, detalle: `$${p.monto} ${p.metodo} cargo=${p.cargoId}` })));
  },
};
