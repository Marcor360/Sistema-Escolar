import { enLotes } from './lotes';

describe('enLotes', () => {
  it('conserva todos los datos y su orden sin pasar del límite', () => {
    const ids = Array.from({ length: 2101 }, (_, i) => i + 1);
    const lotes = enLotes(ids);
    expect(lotes.map((l) => l.length)).toEqual([1000, 1000, 101]);
    expect(lotes.flat()).toEqual(ids);
  });

  it('no genera consultas para una lista vacía', () => expect(enLotes([])).toEqual([]));
});
