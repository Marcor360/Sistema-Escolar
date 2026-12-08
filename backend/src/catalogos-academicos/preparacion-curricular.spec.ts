import { prepararIndicadores } from './preparacion-curricular';

describe('Preparación curricular por plan', () => {
  it('distingue faltantes, inactivas, ajenas y omite planes no publicados', () => {
    const resultado = prepararIndicadores(
      [{ id: 1, nombre: 'Plan A', versionPlan: 'v1' }, { id: 2, nombre: 'Plan B', versionPlan: 'v1' }],
      [{ carreraId: 1, materiaId: 1, activa: true }, { carreraId: 1, materiaId: 2, activa: false }],
      [{ carreraId: 1, materias: [{ materiaId: 1 }, { materiaId: 2 }, { materiaId: 3 }] }],
    );
    expect(resultado).toEqual([{ carreraId: 1, carrera: 'Plan A', versionPlan: 'v1', total: 2,
      capturadas: 1, faltantes: 1, inactivas: 1, ajenas: 1, completa: false }]);
  });
  it('distingue un plan completo de uno sin distribución', () => {
    const carreras = [{ id: 1, nombre: 'Plan A', versionPlan: 'v1' }];
    const malla = [{ carreraId: 1, materiaId: 1, activa: true }];
    expect(prepararIndicadores(carreras, malla, [])[0].faltantes).toBe(1);
    expect(prepararIndicadores(carreras, malla, [{ carreraId: 1, materias: [{ materiaId: 1 }] }])[0].completa).toBe(true);
  });
});
