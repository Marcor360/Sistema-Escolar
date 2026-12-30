import { expect, it } from '@jest/globals';
import * as ExcelJS from 'exceljs';
import { In } from 'typeorm';
import { ContextoIntegracion } from './contexto';
import { Alumno, BitacoraFinanciera, Cargo, CicloEscolar, ConceptoPago, Docente, Grupo, GrupoMateria, Materia, OrdenPago, Pago, PeriodoAcademico, Usuario, UsuarioPlantel } from '../../src/entities';

export function registrarCargasEscolares(ctx: ContextoIntegracion) {
  const tokenDe = async (id: number) => ctx.emitirToken((await ctx.dataSource.getRepository(Usuario).findOneByOrFail({ id })).email);
  const previsualizar = async (tipo: string, contenido: string | Uint8Array<ArrayBuffer>, token: string) => {
    const f = new FormData();
    f.append('tipo', tipo);
    f.append('archivo', new Blob([contenido]), typeof contenido === 'string' ? 'carga.csv' : 'carga.xlsx');
    return ctx.api('/importaciones/preview', { method: 'POST', token, body: f });
  };
  const confirmar = (previewId: string, token: string) => ctx.api('/importaciones/confirmar', { method: 'POST', token, body: { previewId, confirmado: true } });
  const cargar = async (tipo: string, csv: string, token: string) => {
    const p = await previsualizar(tipo, csv, token);
    expect({ tipo, status: p.response.status, errores: p.data.errores }).toEqual({ tipo, status: 201, errores: [] });
    const r = await confirmar(p.data.previewId, token);
    expect({ tipo, status: r.response.status, respuesta: r.data }).toMatchObject({ tipo, status: 201 });
    return r.data as { insertados: number; existentes: number };
  };
  const plantilla = async (tipo: string, token: string) => {
    const r = await fetch(`${ctx.baseUrl}/importaciones/plantilla?tipo=${tipo}`, { headers: { authorization: `Bearer ${token}` } });
    expect(r.status).toBe(200);
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(await r.arrayBuffer());
    return libro;
  };
  const opciones = (libro: ExcelJS.Workbook, campo: string) => {
    const hoja = libro.getWorksheet('Catalogos')!;
    const columna = (hoja.getRow(1).values as string[]).indexOf(campo);
    return (hoja.getColumn(columna).values as string[]).slice(2);
  };

  it('cargas escolares: niveles, carreras, periodos y asignaciones encadenadas con su plantilla', async () => {
    const admin = await tokenDe(ctx.adminId), fin = await tokenDe(ctx.finanzasId), s = ctx.sufijo;
    const repo = ctx.dataSource;
    expect((await previsualizar('NIVELES', 'plantelId,clave,nombre\n1,A,B', fin)).response.status).toBe(403);
    const ajeno = await previsualizar('NIVELES', `plantelId,clave,nombre\n${ctx.otroPlantelId},QNA${s},Ajeno`, admin);
    expect(ajeno.data.errores[0].mensaje).toContain('fuera de tu alcance');
    expect(ajeno.data.previewId).toBeNull();

    const niveles = `plantelId,clave,nombre\n${ctx.plantelId},QNL${s},Nivel masivo\n${ctx.plantelId},qnl${s},Repetido`;
    expect(await cargar('NIVELES', niveles, admin)).toMatchObject({ insertados: 1, existentes: 1 });
    expect((await previsualizar('NIVELES', niveles, admin)).data).toMatchObject({ validos: 0, previewId: null });

    const nivel = opciones(await plantilla('CARRERAS', admin), 'nivelId').find((o) => o.includes('Nivel masivo'))!;
    expect(await cargar('CARRERAS', `plantelId,nivelId,clave,nombre,versionPlan\n${ctx.plantelId},${nivel},QCL${s},Carrera masiva,2024`, admin)).toMatchObject({ insertados: 1 });

    const ciclo = await repo.getRepository(CicloEscolar).save({ clave: `QCM${s}`, nombre: 'Ciclo masivo', fechaInicio: '2056-01-01', fechaFin: '2056-12-31', estado: 'PREPARACION' as const });
    const carrera = opciones(await plantilla('PERIODOS', admin), 'carreraId').find((o) => o.includes('Carrera masiva'))!;
    const cabecera = 'plantelId,carreraId,cicloId,clave,nombre,tipo,numero,fechaInicio,fechaFin';
    const fuera = await previsualizar('PERIODOS', `${cabecera}\n${ctx.plantelId},${carrera},${ciclo.id},S1,Primero,SEMESTRAL,1,2055-01-01,2056-06-30`, admin);
    expect(fuera.data.errores[0].mensaje).toContain('2056-01-01');
    expect(await cargar('PERIODOS', `${cabecera}\n${ctx.plantelId},${carrera},${ciclo.id},S1,Primero,SEMESTRAL,1,2056-01-01,2056-06-30\n${ctx.plantelId},${carrera},${ciclo.id},S2,Segundo,SEMESTRAL,2,,`, admin)).toMatchObject({ insertados: 2 });
    expect(await repo.getRepository(PeriodoAcademico).countBy({ cicloId: ciclo.id })).toBe(2);

    const maestro = await repo.getRepository(Usuario).save({ email: `maestro_masivo_${s}@example.invalid`, passwordHash: 'fixture-sin-acceso', nombre: 'Maestro', apellidoPaterno: 'Masivo', activo: true });
    const docente = await repo.getRepository(Docente).save({ usuarioId: maestro.id, numEmpleado: `QEM${s}` });
    await repo.getRepository(UsuarioPlantel).save({ usuarioId: docente.usuarioId, plantelId: ctx.plantelId, activo: true });
    const ajenoAlPlantel = await repo.getRepository(Docente).findOneByOrFail({ id: ctx.docenteFueraDeAlcanceId });
    const grupo = await repo.getRepository(Grupo).save({ plantelId: ctx.plantelId, cicloId: ciclo.id, nombre: `Masivo ${s}` });
    const materias = await repo.getRepository(Materia).save(['A', 'B', 'C'].map((l) => ({ clave: `QAS${l}${s}`, nombre: `Materia masiva ${l}` })));
    const sinDocente = await repo.getRepository(GrupoMateria).save({ grupoId: grupo.id, materiaId: materias[0].id, docenteId: null });

    const libro = await plantilla('ASIGNACIONES', admin);
    const grupoElegido = opciones(libro, 'grupoId').find((o) => o.includes(grupo.nombre))!;
    expect(opciones(libro, 'numEmpleado').some((o) => o.startsWith(`${ajenoAlPlantel.numEmpleado} |`))).toBe(false);
    const rechazo = await previsualizar('ASIGNACIONES', `grupoId,materiaClave,numEmpleado\n${grupo.id},${materias[1].clave},${ajenoAlPlantel.numEmpleado}`, admin);
    expect(rechazo.data.errores[0].mensaje).toContain('no está asignado al plantel');

    const hoja = libro.getWorksheet('ASIGNACIONES')!;
    hoja.addRow([grupoElegido, materias[0].clave, docente.numEmpleado]);
    hoja.addRow([grupoElegido, materias[1].clave, docente.numEmpleado]);
    hoja.addRow([grupoElegido, materias[2].clave, '']);
    const p = await previsualizar('ASIGNACIONES', Uint8Array.from(Buffer.from(await libro.xlsx.writeBuffer())), admin);
    expect(p.data).toMatchObject({ validos: 3, errores: [] });
    expect((await confirmar(p.data.previewId, admin)).data).toMatchObject({ insertados: 3 });
    const clases = await repo.getRepository(GrupoMateria).find({ where: { grupoId: grupo.id }, order: { materiaId: 'ASC' }, loadEagerRelations: false });
    expect(clases.map((c) => c.docenteId)).toEqual([docente.id, docente.id, null]);
    expect(clases[0].id).toBe(sinDocente.id);
  });

  it('cargas financieras: conceptos, cargos y pagos respetan saldo, duplicados y alcance', async () => {
    const fin = await tokenDe(ctx.finanzasId), root = await tokenDe(ctx.superadminId), s = ctx.sufijo;
    const cargos = ctx.dataSource.getRepository(Cargo), pagos = ctx.dataSource.getRepository(Pago);
    expect(await cargar('CONCEPTOS', `clave,nombre,tipo,montoBase,aplicaRecargo\nQUN${s},Uniforme masivo,OTRO,"1,200.50",SI`, fin)).toMatchObject({ insertados: 1 });
    expect(await ctx.dataSource.getRepository(ConceptoPago).findOneByOrFail({ clave: `QUN${s}` })).toMatchObject({ montoBase: 1200.5, aplicaRecargo: true });

    const alumno = await ctx.dataSource.getRepository(Alumno).findOneByOrFail({ id: ctx.alumnoId });
    const cabecera = 'matricula,conceptoClave,descripcion,monto,descuento,fechaVencimiento';
    const csv = `${cabecera}\n${alumno.matricula},QUN${s},Masivo A ${s},,200.50,2056-02-01\n${alumno.matricula},QUN${s},Masivo B ${s},500,,2056-02-01`;
    const malos = await previsualizar('CARGOS', `${csv}\nNOEXISTE,QUN${s},X,1,,\n${alumno.matricula},QUN${s},Excede,10,11,`, fin);
    expect(malos.data.errores.map((e: { fila: number }) => e.fila)).toEqual([4, 5]);
    expect(malos.data.previewId).toBeNull();
    const dobles = await Promise.all([previsualizar('CARGOS', csv, fin), previsualizar('CARGOS', csv, fin)]);
    await Promise.all(dobles.map((d) => confirmar(d.data.previewId, fin)));
    const creados = await cargos.find({ where: { descripcion: In([`Masivo A ${s}`, `Masivo B ${s}`]) }, order: { descripcion: 'ASC' } });
    expect(creados.map((c) => [c.monto, c.descuento, c.plantelId, c.estatus])).toEqual([[1200.5, 200.5, alumno.plantelId, 'PENDIENTE'], [500, 0, alumno.plantelId, 'PENDIENTE']]);

    const [a, b] = creados;
    expect(opciones(await plantilla('PAGOS', fin), 'cargoId')).toEqual(expect.arrayContaining([expect.stringContaining(`${a.id} | ${alumno.matricula}`)]));
    const encabezado = 'cargoId,matricula,monto,metodo,fechaPago,referencia';
    const invalidos = await previsualizar('PAGOS', [encabezado,
      `${a.id},OTRA,10,EFECTIVO,2026-01-15,`, `${a.id},${alumno.matricula},10,EFECTIVO,2056-01-01,`, `${a.id},${alumno.matricula},10,TRANSFERENCIA,2026-01-15,`,
      `${a.id},${alumno.matricula},600,EFECTIVO,2026-01-15,`, `${a.id},${alumno.matricula},600,EFECTIVO,2026-01-16,`].join('\n'), fin);
    expect(invalidos.data.errores.map((e: { fila: number }) => e.fila)).toEqual([2, 3, 4, 6]);

    const validos = `${encabezado}\n${a.id},${alumno.matricula},1000,TRANSFERENCIA,2026-01-15,REF${s}\n${b.id},${alumno.matricula},100,EFECTIVO,2026-01-15,`;
    const intento = await previsualizar('PAGOS', validos, fin);
    const orden = await ctx.dataSource.getRepository(OrdenPago).save({ alumnoId: alumno.id, plantelId: alumno.plantelId, cargoId: b.id, monto: 400, descripcion: 'En línea', estatus: 'PENDIENTE' as const });
    expect((await confirmar(intento.data.previewId, fin)).response.status).toBe(409);
    expect(await pagos.countBy({ cargoId: In([a.id, b.id]) })).toBe(0);
    await ctx.dataSource.getRepository(OrdenPago).delete(orden.id);
    expect((await confirmar(intento.data.previewId, fin)).data).toMatchObject({ insertados: 2 });
    expect((await cargos.findOneByOrFail({ id: a.id })).estatus).toBe('PAGADO');
    expect((await cargos.findOneByOrFail({ id: b.id })).estatus).toBe('PARCIAL');
    expect((await previsualizar('PAGOS', validos, root)).data).toMatchObject({ validos: 0, previewId: null, errores: [] });
    expect(await ctx.dataSource.getRepository(BitacoraFinanciera).countBy({ accion: 'IMPORTAR_PAGO', usuarioId: ctx.finanzasId })).toBe(2);
  });

  it('cargas financieras: 500 cargos y 500 pagos se confirman sin agotar el tiempo de la petición', async () => {
    const fin = await tokenDe(ctx.finanzasId), s = ctx.sufijo;
    const alumno = await ctx.dataSource.getRepository(Alumno).findOneByOrFail({ id: ctx.alumnoId });
    await cargar('CONCEPTOS', `clave,nombre,tipo\nQLT${s},Lote masivo,OTRO`, fin);
    const filas = Array.from({ length: 500 }, (_, i) => i);
    const medir = async (tipo: string, csv: string) => {
      const inicio = Date.now();
      expect(await cargar(tipo, csv, fin)).toMatchObject({ insertados: 500 });
      return Date.now() - inicio;
    };
    const cargosMs = await medir('CARGOS', ['matricula,conceptoClave,descripcion,monto', ...filas.map((i) => `${alumno.matricula},QLT${s},Lote ${i} ${s},100`)].join('\n'));
    const cargos = await ctx.dataSource.getRepository(Cargo).find({ where: { concepto: { clave: `QLT${s}` } }, loadEagerRelations: false });
    const pagosMs = await medir('PAGOS', ['cargoId,matricula,monto,metodo,fechaPago', ...cargos.map((c) => `${c.id},${alumno.matricula},100,EFECTIVO,2026-01-15`)].join('\n'));
    expect(await ctx.dataSource.getRepository(Cargo).countBy({ concepto: { clave: `QLT${s}` }, estatus: 'PAGADO' })).toBe(500);
    console.log(JSON.stringify({ prueba: 'cargas_financieras_500', motor: process.env.DB_TYPE, cargosMs, pagosMs }));
    expect(Math.max(cargosMs, pagosMs)).toBeLessThan(30_000);
  });
}
