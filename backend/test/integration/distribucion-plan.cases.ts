import { curpFicticia } from './identidad-ficticia';
import { Workbook } from 'exceljs';
import { expect, it } from '@jest/globals';
import { GrupoMateria, Inscripcion, MateriaContexto, Usuario } from '../../src/entities';
import { ContextoIntegracion } from './contexto';

export function registrarDistribucionPlan(ctx: ContextoIntegracion) {
  it('distribución curricular: reutiliza el periodo, conserva su revisión y filtra inscripciones por plantel', async () => {
    const token = await ctx.emitirToken(
      (await ctx.dataSource.manager.findOneByOrFail(Usuario, { id: ctx.adminId })).email,
    );
    const root = await ctx.emitirToken(
      (await ctx.dataSource.manager.findOneByOrFail(Usuario, { id: ctx.superadminId })).email,
    );
    const post = async (ruta: string, body: unknown) => {
      const respuesta = await ctx.api(ruta, { method: 'POST', body, token: root });
      expect(respuesta.response.status).toBe(201);
      return respuesta.data;
    };
    const plantelId = ctx.plantelId;
    const nivel = await post('/academico/catalogos/niveles', {
      plantelId,
      clave: 'N' + ctx.sufijo,
      nombre: 'Nivel curricular',
    });
    const carrera = await post('/academico/catalogos/carreras', {
      plantelId,
      nivelId: nivel.id,
      clave: 'C' + ctx.sufijo,
      nombre: 'Carrera curricular',
      versionPlan: 'v1',
    });
    const materia = await post('/academico/materias', {
      clave: 'A' + ctx.sufijo,
      nombre: 'Asignatura A',
      creditos: 4,
    });
    const optativa = await post('/academico/materias', {
      clave: 'B' + ctx.sufijo,
      nombre: 'Asignatura B',
      creditos: 2,
    });
    const ruta = '/academico/catalogos/carreras/' + carrera.id + '/distribucion';
    const obligatoria = {
      materiaId: materia.id,
      periodo: 1,
      tipo: 'OBLIGATORIA',
      creditos: 4,
      horas: 40,
      requisitos: [],
    };
    const plan = {
      revision: 0,
      modalidad: 'Mixta',
      duracion: 2,
      periodicidad: 'SEMESTRAL',
      fuente: 'Programa de prueba',
      materias: [obligatoria, { ...obligatoria, materiaId: optativa.id, tipo: 'OPTATIVA' }],
    };
    const guardar = (p: typeof plan) => ctx.api(ruta, { method: 'PATCH', token, body: p });
    expect((await guardar(plan)).response.status).toBe(200);
    expect((await guardar(plan)).response.status).toBe(409);
    const ciclo = await post('/academico/ciclos', {
      clave: 'DP' + ctx.sufijo,
      nombre: 'Ciclo curricular',
      fechaInicio: '2061-01-01',
      fechaFin: '2061-12-31',
    });
    const periodo = await post('/academico/catalogos/periodos', {
      plantelId,
      carreraId: carrera.id,
      cicloId: ciclo.id,
      clave: 'S1',
      nombre: 'Primero',
      tipo: 'SEMESTRAL',
      numero: 1,
    });
    expect(await ctx.dataSource.manager.countBy(MateriaContexto, { periodoAcademicoId: periodo.id })).toBe(2);
    expect(
      (await guardar({ ...plan, revision: 1, materias: [{ ...obligatoria, periodo: 2 }] })).response.status,
    ).toBe(200);
    const historial = await ctx.api(ruta + '/historial?porPagina=1', { token });
    expect(historial.response.status).toBe(200);
    expect(historial.response.headers.get('cache-control')).toContain('no-store');
    expect(historial.data.total).toBe(2);
    expect(historial.data.datos).toEqual([expect.objectContaining({ revision: 2, usuarioId: ctx.adminId })]);
    const primeraRevision = await ctx.api(ruta + '/historial/1', { token });
    expect(primeraRevision.response.status).toBe(200);
    expect(primeraRevision.data.materias).toEqual(plan.materias);
    expect((await ctx.api(ruta + '/historial/2', { token })).data.materias).toEqual([{ ...obligatoria, periodo: 2 }]);
    expect((await ctx.api(ruta + '/historial/999', { token })).response.status).toBe(404);
    const previstas = await ctx.api('/academico/catalogos/periodos/' + periodo.id + '/materias-previstas', {
      token,
    });
    expect(previstas.data.map((m: { id: number }) => m.id)).toEqual([materia.id]);
    const grupo = await post('/academico/grupos', {
      plantelId,
      cicloId: ciclo.id,
      nivelId: nivel.id,
      carreraId: carrera.id,
      periodoAcademicoId: periodo.id,
      nombre: 'G' + ctx.sufijo,
    });
    expect(await ctx.dataSource.manager.countBy(GrupoMateria, { grupoId: grupo.id })).toBe(1);
    expect(
      await ctx.dataSource.manager.findOneBy(GrupoMateria, { grupoId: grupo.id, materiaId: materia.id }),
    ).toBeTruthy();
    // Reproduce el defecto histórico de un grupo creado sin sus clases, en datos sintéticos.
    await ctx.dataSource.manager.delete(GrupoMateria, { grupoId: grupo.id });
    const rutaConciliar = '/academico/grupos/'+grupo.id+'/conciliacion-materias';
    const preview = await ctx.api(rutaConciliar, { token });
    expect(preview.response.status).toBe(200);
    expect(preview.data).toMatchObject({ revision: 1, materias: [{ id: materia.id }], inscritos: 0 });
    expect(await ctx.dataSource.manager.countBy(GrupoMateria, { grupoId: grupo.id })).toBe(0);
    const finanzasAjeno = await ctx.emitirFinanzasB();
    expect((await ctx.api(rutaConciliar, { token: finanzasAjeno })).response.status).toBe(403);
    const confirmar = { revision: 1, materiaIds: [materia.id], confirmado: true, evidencia: 'Autorización sintética QA' };
    expect((await ctx.api(rutaConciliar, { method: 'POST', token, body: { ...confirmar, revision: 2 } })).response.status).toBe(409);
    expect((await ctx.api(rutaConciliar, { method: 'POST', token, body: { ...confirmar, materiaIds: [optativa.id] } })).response.status).toBe(409);
    expect((await ctx.api(rutaConciliar, { method: 'POST', token, body: confirmar })).response.status).toBe(201);
    expect((await ctx.api(rutaConciliar, { method: 'POST', token, body: confirmar })).response.status).toBe(409);
    expect(await ctx.dataSource.manager.countBy(GrupoMateria, { grupoId: grupo.id })).toBe(1);
    const preparacion = await ctx.api('/academico/grupos/preparacion?cicloId='+ciclo.id+'&plantelId='+plantelId, { token });
    expect(preparacion.response.status).toBe(200);
    expect(preparacion.data.datos.find((g: { id: number }) => g.id === grupo.id).preparacion).toMatchObject({
      asignadas: 1, esperadas: 1, pendientes: 0, criterio: 'OBLIGATORIAS',
    });
    const correo = 'curriculo'+ctx.sufijo+'@example.invalid';
    const alumno = await post('/alumnos', {
      plantelId, email:correo, matricula:'DP'+ctx.sufijo, curp:curpFicticia(), nombre:'Alumno', apellidoPaterno:'Curricular',
    });
    await ctx.dataSource.manager.save(Inscripcion, {
      alumnoId: alumno.id,
      grupoId: grupo.id,
      estatus: 'ACTIVA',
    });
    const filtro =
      '/alumnos?plantelId=' +
      plantelId +
      '&grupoId=' +
      grupo.id +
      '&periodoAcademicoId=' +
      periodo.id +
      '&nivelId=' +
      nivel.id;
    expect((await ctx.api(filtro + '&carreraId=' + carrera.id, { token })).data.total).toBe(1);
    expect((await ctx.api(filtro + '&carreraId=' + (carrera.id + 1), { token })).data.total).toBe(0);
    expect(
      (await ctx.api('/alumnos?plantelId=' + ctx.otroPlantelId + '&grupoId=' + grupo.id, { token })).response
        .status,
    ).toBe(403);
    const control = '/academico/control-curricular';
    const rutaPlan = control + '/planes/' + carrera.id;
    const rvoe = { numero: 'RVOE-QA', desde: '2060-01-01', evidencia: 'Acuerdo sintético de prueba' };
    await post(rutaPlan + '/rvoe', rvoe);
    expect((await ctx.api(rutaPlan + '/rvoe', { token })).data.versiones[0].numero).toBe('RVOE-QA');
    const resolucion = {
      alumnoId: alumno.id,
      materiaId: materia.id,
      tipo: 'EQUIVALENCIA',
      folio: 'QA-001',
      fecha: '2026-01-01',
      procedencia: 'Institución de prueba',
      autoridadEmisora:'Autoridad de prueba',referenciaDocumental:'Expediente QA resolución 001',
    };
    expect((await ctx.api(rutaPlan+'/resoluciones',{method:'POST',token:root,body:{...resolucion,referenciaDocumental:''}})).response.status).toBe(400);
    await post(rutaPlan + '/resoluciones', resolucion);
    const segunda = await post(rutaPlan + '/resoluciones', resolucion);
    expect(segunda.folio).toBe('QA-001');
    expect((await ctx.api(rutaPlan+'/resoluciones',{method:'POST',token:root,body:{...resolucion,referenciaDocumental:'Otro expediente oficial'}})).response.status).toBe(409);
    const registradas=await ctx.api(rutaPlan+'/resoluciones',{token});
    expect(registradas.response.status).toBe(200);expect(registradas.data.datos).toEqual(expect.arrayContaining([expect.objectContaining({folio:'QA-001',estado:'PENDIENTE_CONCILIACION',autoridadEmisora:resolucion.autoridadEmisora})]));
    const rutaRevision = rutaPlan + '/resoluciones/' + segunda.id + '/revision';
    const revision = { revision: 0, estado: 'VALIDADA', evidencia: 'Revisión documental sintética QA' };
    expect((await ctx.api(rutaRevision, { method: 'PATCH', token: root, body: revision })).response.status).toBe(403);
    expect((await ctx.api(rutaRevision, { method: 'PATCH', token, body: revision })).response.status).toBe(200);
    expect((await ctx.api(rutaRevision, { method: 'PATCH', token, body: revision })).response.status).toBe(409);
    expect((await ctx.api(rutaPlan+'/resoluciones',{token})).data.datos).toEqual(expect.arrayContaining([
      expect.objectContaining({id:segunda.id,revisionDocumental:'VALIDADA',revisionNumero:1,estado:'PENDIENTE_CONCILIACION'}),
    ]));
    await post(rutaPlan + '/certificacion', {
      revision: 0,
      evidencia: 'Catálogo institucional de prueba',
      decimalesPromedio: 2,
      asignaturas: [{ clave: materia.clave, idAsignatura: '100', idTipoAsignatura: '1', creditos: '4' }],
    });
    const alumnoToken = await ctx.emitirToken(correo);
    expect((await ctx.api(ruta + '/historial', { token: alumnoToken })).response.status).toBe(403);
    expect((await ctx.api(ruta + '/historial/1', { token: alumnoToken })).response.status).toBe(403);
    expect((await ctx.api(control + '/mi-avance', { token: root })).response.status).toBe(403);
    expect((await ctx.api(control + '/mi-avance', { token })).response.status).toBe(403);
    const rutaVinculo = rutaPlan + '/alumnos/' + alumno.id + '/revision';
    expect((await ctx.api(rutaVinculo, { token })).data.vinculacion).toBeNull();
    expect((await ctx.api(rutaVinculo, { token: alumnoToken })).response.status).toBe(403);
    const previo = await ctx.api(control + '/mi-avance', { token: alumnoToken });
    expect(previo.data).toEqual(expect.arrayContaining([expect.objectContaining({ id:carrera.id, revisionCurricular:null, resumen:expect.objectContaining({creditosPlan:null}) })]));
    const vinculo = { revision:1, evidencia:'Autorización curricular sintética QA' };
    expect((await ctx.api(rutaVinculo, { method:'POST', token:alumnoToken, body:vinculo })).response.status).toBe(403);
    expect((await ctx.api(rutaVinculo, { method:'POST', token, body:{...vinculo,revision:999} })).response.status).toBe(404);
    expect((await ctx.api(rutaVinculo, { method:'POST', token, body:vinculo })).response.status).toBe(201);
    expect((await ctx.api(rutaVinculo, { method:'POST', token, body:vinculo })).response.status).toBe(201);
    expect((await ctx.api(rutaVinculo, { method:'POST', token, body:{...vinculo,revision:2} })).response.status).toBe(409);
    const propio=await ctx.api(control + '/mi-avance', { token: alumnoToken });
    expect(propio.data).toEqual(expect.arrayContaining([expect.objectContaining({
      id:carrera.id,revisionCurricular:1,revisionReferencia:1,
      materias:expect.arrayContaining([expect.objectContaining({id:materia.id,periodo:1,creditos:4}),expect.objectContaining({id:optativa.id,periodo:1})]),
    })]));
    expect(propio.response.status).toBe(200);
    expect(propio.response.headers.get('cache-control')).toContain('no-store');
    expect(propio.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: carrera.id, version: 'v1',
          resumen: expect.objectContaining({porcentaje:null,creditosAcreditados:null,conclusionCurricular:null}),
          materias: expect.arrayContaining([expect.objectContaining({ estado: 'Resolución registrada',codigoEstado:'SIN_REGLA' })]),
        }),
      ]),
    );
    expect(
      (await ctx.api(control + '/planteles/' + plantelId + '/resumen', { token })).data.resoluciones,
    ).toBeGreaterThan(0);
    expect(
      (await ctx.api(control + '/planteles/' + ctx.otroPlantelId + '/exportacion', { token })).response
        .status,
    ).toBe(403);
    const descarga = await fetch(ctx.baseUrl + control + '/planteles/' + plantelId + '/exportacion', {
      headers: { Authorization: 'Bearer ' + token },
    });
    expect(descarga.status).toBe(200);
    const libro = new Workbook();
    await libro.xlsx.load(Buffer.from(await descarga.arrayBuffer()) as never);
    expect(libro.getWorksheet('Planes')?.getColumn(1).values).toContain(carrera.id);
    expect(libro.getWorksheet('RVOE')?.getColumn(2).values).toContain(rvoe.numero);
    expect(libro.getWorksheet('Resoluciones')?.getColumn(5).values).toContain(resolucion.folio);
  });
}
