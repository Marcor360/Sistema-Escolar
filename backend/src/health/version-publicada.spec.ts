import { versionPublicada } from './version-publicada';
describe('Versión publicada', () => {
  it('solo devuelve versiones expresamente configuradas y válidas', () => {
    for (const valor of [undefined, '', '1.2', '1.2.3-beta', '01.2.3', '1.2.3/']) expect(versionPublicada(valor)).toBeNull();
    expect(versionPublicada(' 1.42.6 ')).toBe('1.42.6');
  });
});
