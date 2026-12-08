import { contarObligatorias } from './preparacion-grupos';
import type { MateriaCurricular } from '../entities';

const materia = (materiaId: number, tipo: MateriaCurricular['tipo']): MateriaCurricular =>
  ({ materiaId, tipo, periodo: 1, creditos: 4, horas: 40, requisitos: [] });

describe('Preparación curricular de grupos', () => {
  const plan = [materia(1, 'OBLIGATORIA'), materia(2, 'OBLIGATORIA'), materia(3, 'OPTATIVA')];
  it('no presenta optativas sin asignar como pendientes obligatorias', () => {
    expect(contarObligatorias(plan, new Set([1, 2]))).toEqual({ esperadas: 2, pendientes: 0, criterio: 'OBLIGATORIAS' });
  });
  it('una optativa asignada no compensa una obligatoria ausente o sin contexto activo', () => {
    expect(contarObligatorias(plan, new Set([1, 3, 99]))).toEqual({ esperadas: 2, pendientes: 1, criterio: 'OBLIGATORIAS' });
  });
  it('distingue un periodo sin obligatorias de uno con pendientes', () => {
    expect(contarObligatorias([materia(3, 'OPTATIVA')], new Set())).toEqual({ esperadas: 0, pendientes: 0, criterio: 'OBLIGATORIAS' });
  });
});
