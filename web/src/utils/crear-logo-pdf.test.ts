import { expect, it } from 'vitest';
import { esLogoClaro } from './crear-logo-pdf';

const pixeles = (...valores: number[]) => new Uint8ClampedArray(valores);

it('detecta logos claros sin contar los píxeles transparentes', () => {
  expect(esLogoClaro(pixeles(255, 255, 255, 255, 0, 0, 0, 0))).toBe(true);
  expect(esLogoClaro(pixeles(157, 53, 29, 255, 157, 53, 29, 255, 255, 255, 255, 255))).toBe(false);
  expect(esLogoClaro(pixeles(0, 0, 0, 0))).toBe(false);
});
