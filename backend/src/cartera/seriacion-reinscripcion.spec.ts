import { acreditaRequisito } from './seriacion-reinscripcion';
import type { HistorialEgreso } from '../titulacion/historial-egreso';

const aprobada: HistorialEgreso['materias'][number] = {
  claseId: 1, materia: 'A', nombre: 'Requisito', creditos: 4, carreraPlanId: 1, ciclo: 'QA', grupo: 'QA',
  intento: 0, estado: 'HISTORICA', resultado: 8, escala: 10, publicada: true, notas: [],
};
describe('Seriación documentada', () => {
  it('solo acredita un resultado definitivo válido', () => {
    expect(acreditaRequisito([aprobada], null)).toBe(true);
    expect(acreditaRequisito([{ ...aprobada, resultado: 59.9, escala: 100 }], null)).toBe(false);
    expect(acreditaRequisito([{ ...aprobada, publicada: false }], null)).toBe(false);
    expect(acreditaRequisito([], null)).toBe(false);
  });
  it('conserva pendientes y evita acreditar intentos ambiguos', () => {
    expect(acreditaRequisito([aprobada, { ...aprobada, intento: 2, estado: 'ACTIVA' }], null)).toBe(false);
    expect(acreditaRequisito([aprobada, { ...aprobada, intento: 2, estado: 'FINALIZADA' }], null)).toBe(false);
    expect(acreditaRequisito([{ ...aprobada, resultado: 5 }, { ...aprobada, intento: 2, estado: 'FINALIZADA' }], null)).toBe(true);
  });
});
