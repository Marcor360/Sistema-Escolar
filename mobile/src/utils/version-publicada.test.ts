import { describe, expect, it } from 'vitest';
import { hayActualizacion } from './version-publicada';
describe('Aviso de actualización móvil', () => {
  it('compara versiones numéricamente', () => {
    expect(hayActualizacion('1.42.9', '1.42.10')).toBe(true);
    expect(hayActualizacion('1.42.9', '1.43.0')).toBe(true);
    for (const valor of [null, undefined, '', '1.42.9', '1.42.8', '2.0.0-beta', '01.2.3'])
      expect(hayActualizacion('1.42.9', valor)).toBe(false);
  });
});
