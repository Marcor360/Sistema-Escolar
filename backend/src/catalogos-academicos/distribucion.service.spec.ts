import { validarDistribucion } from './distribucion.service';
import { DistribucionDto } from './distribucion.dto';
const materia = {
  materiaId: 1,
  periodo: 1,
  tipo: 'OBLIGATORIA' as const,
  creditos: 2.5,
  horas: 40,
  requisitos: [],
};
const plan: DistribucionDto = {
  revision: 0,
  duracion: 2,
  periodicidad: 'SEMESTRAL',
  modalidad: 'Mixta',
  fuente: 'Programa autorizado',
  materias: [materia, { ...materia, materiaId: 2, periodo: 2, requisitos: [1] }],
};
describe('Distribución curricular', () => {
  it('acepta requisitos de un periodo anterior', () => expect(() => validarDistribucion(plan)).not.toThrow());
  it.each(
    [
      [materia, { ...materia, periodo: 2 }],
      [{ ...materia, periodo: 3 }],
      [{ ...materia, requisitos: [1] }],
      [{ ...materia, requisitos: [99] }],
    ].map((materias) => ({ materias })),
  )('rechaza relaciones incompatibles', ({ materias }) =>
    expect(() => validarDistribucion({ ...plan, materias })).toThrow(),
  );
});
