import { ClaseKardex, ContenidoKardex, datosVerificacion, fechaLarga, filasKardex, folio, resumenKardex } from './contenido-documento';
import { documentoPdf } from './documento-pdf';
import type { DocumentoEmitido } from '../entities';

type Materia = Parameters<typeof filasKardex>[0][number];
const materia = (datos: Partial<Materia>): Materia => ({
  claseId: 1, materia: 'MAT', nombre: 'Matemáticas', creditos: 6, carreraPlanId: 3, ciclo: '2026-A', grupo: '1A',
  intento: 0, estado: 'HISTORICA', resultado: 8, escala: 10, publicada: true, notas: [], ...datos,
});

const clase = (datos: Partial<ClaseKardex> = {}): ClaseKardex => ({ plantelId: 1, fechaInicio: '2026-01-01', especial: false, ...datos });

describe('contenido de constancias y kárdex', () => {
  it('incluye solo resultados definitivos y cerrados del plan, sin programas especiales', () => {
    const { filas } = filasKardex([
      materia({}), materia({ claseId: 2, publicada: false }), materia({ claseId: 3, resultado: null }),
      materia({ claseId: 4, carreraPlanId: 9 }), materia({ claseId: 5 }),
    ], 3, new Map([1, 2, 3, 4, 5].map((id) => [id, clase({ especial: id === 5 })])));
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ clave: 'MAT', calificacion: 8, escala: 10 });
  });

  it('promedia en base 10 el último resultado de cada materia aunque cambie la escala', () => {
    const { filas } = filasKardex([
      materia({ resultado: 5 }), materia({ claseId: 2, materia: 'FIS', resultado: 95, escala: 100 }), materia({ claseId: 3, intento: 1, resultado: 7 }),
    ], 3, new Map([1, 2, 3].map((id) => [id, clase()])));
    expect(resumenKardex(filas)).toEqual({ materias: 2, promedio: 8.25 });
  });

  it('toma el último resultado por fecha del ciclo, aunque la clase anterior se haya cargado después, y reúne sus planteles', () => {
    const { filas, planteles } = filasKardex(
      [materia({ claseId: 1, ciclo: '2026-B', resultado: 9 }), materia({ claseId: 2, ciclo: '2026-A', resultado: 5 })], 3,
      new Map([[1, clase({ fechaInicio: '2026-08-01' })], [2, clase({ plantelId: 2 })]]),
    );
    expect(filas.map((f) => f.ciclo)).toEqual(['2026-A', '2026-B']);
    expect(resumenKardex(filas)).toEqual({ materias: 1, promedio: 9 });
    expect(planteles).toEqual([2, 1]);
  });

  it('la verificación no revela matrícula ni calificaciones por materia', () => {
    const contenido: ContenidoKardex = {
      institucion: 'IUA', plantel: 'Centro', alumno: 'Alumno Prueba', matricula: 'A-1', plan: 'Derecho', rvoe: null,
      planteles: [1], filas: filasKardex([materia({})], 3, new Map([[1, clase()]])).filas, materias: 1, promedio: 8,
    };
    const datos = datosVerificacion('KARDEX', contenido);
    expect(datos).toEqual({ titulo: 'Kárdex de calificaciones', institucion: 'IUA', plantel: 'Centro', alumno: 'Alumno Prueba', plan: 'Derecho', materias: 1, promedio: 8 });
  });

  it('forma folios estables y fechas civiles sin cambiar de día', () => {
    expect(folio({ tipo: 'CONSTANCIA', id: 12 })).toBe('CE-000012');
    expect(fechaLarga('2026-01-01')).toBe('1 de enero de 2026');
    expect(fechaLarga(new Date('2026-01-02T03:00:00Z'))).toBe('1 de enero de 2026');
  });

  it('genera el PDF de un kárdex de varias páginas', async () => {
    const filas = Array.from({ length: 60 }, (_, i) => ({ ciclo: `2026-${Math.floor(i / 12)}`, clave: `M${i}`, materia: `Materia ${i}`, creditos: 6, intento: 0, calificacion: 9, escala: 10 }));
    const contenido: ContenidoKardex = { planteles: [1], institucion: 'IUA', plantel: 'Centro', alumno: 'Alumno Prueba', matricula: 'A-1', plan: 'Derecho', rvoe: null, filas, ...resumenKardex(filas) };
    const pdf = await documentoPdf({ id: 1, tipo: 'KARDEX', codigo: 'a'.repeat(32), contenidoJson: JSON.stringify(contenido), createdAt: new Date(), canceladoEn: null } as DocumentoEmitido, 'https://portal.example.invalid/verificar/x');
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(1);
  });
});
