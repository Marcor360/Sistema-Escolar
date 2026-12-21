import { diagnosticarReferencia } from './diagnostico-referencia-iua';

it('concilia por ID, conserva coincidencias como candidatos y aísla las propuestas', () => {
  const resultado = diagnosticarReferencia({
    lote: 'a'.repeat(64), archivo: 'qa.xlsx',
    carreras: [{ idCarrera: 1, nombre: 'Plan A', nivel: '81' }, { idCarrera: 2, nombre: 'Plan B', nivel: '81' }],
    asignaturas: [
      { idCarrera: 1, idAsignatura: 1, clave: '001', nombre: 'Introducción al derecho' },
      { idCarrera: 1, idAsignatura: 2, clave: '001', nombre: 'Otra materia' },
      { idCarrera: 2, idAsignatura: 1, clave: '078', nombre: 'INTRODUCCION  AL DERECHO' },
    ],
    programas: [
      { idCarrera: 1, idAsignatura: 1, campus: '01', plan: '2024', rvoe: '00123', plantelId: 10, nivelId: 11 },
      { idCarrera: 2, idAsignatura: 1, campus: null, plan: '2020', rvoe: '00456', plantelId: null, nivelId: null },
    ],
    publicaciones: [{ idCarrera: 1, carreraId: 50, campus: '01', rvoe: '00123' }],
    malla: [{ carreraId: 50, materiaId: 5, idAsignatura: 1, clave: 'CAMBIO', activa: false }],
    distribuciones: [{ carreraId: 50, revision: 1, materias: [{ materiaId: 5 }, { materiaId: 91 }] }],
    propuestas: [{ idCarrera: 2, filaCampus: 3, rvoe: '00456', plan: '2020', estado: 'PENDIENTE_VALIDACION' }],
  });
  expect(resultado.conteos).toEqual({ carreras: 2, asignaturas: 3, programas: 2, publicaciones: 1, propuestas: 1 });
  expect(resultado.porPrograma[0]).toMatchObject({ sinRelacion: [2], sinDistribuir: [1], claveDiferente: [1], ajenas: [91], clavesDuplicadas: [{ clave: '001', ids: [1, 2] }], contextos: [{ plantelId: 10, nivelId: 11 }] });
  expect(resultado.porPrograma[1]).toMatchObject({ sinCampus: [1], publicacion: null, sinMalla: [] });
  expect(resultado.candidatos).toMatchObject([{ criterio: 'NOMBRE', asignaturas: [{ idCarrera: 1, clave: '001' }, { idCarrera: 2, clave: '078' }] }]);
  expect(resultado.propuestas[0].estado).toBe('PENDIENTE_VALIDACION');
  expect(resultado.referenciaDocumentada.asignaturas).toBe(957);
});
