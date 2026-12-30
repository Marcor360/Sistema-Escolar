import { mimePorNombre, seAbreEnNavegador } from './tipos-archivo';

describe('tipos de archivo publicados', () => {
  it.each([
    ['guía.PDF', 'application/pdf', true],
    ['apuntes.txt', 'text/plain', true],
    ['foto.jpg', 'image/jpeg', true],
    ['datos.csv', 'text/csv', false],
    ['tarea.zip', 'application/zip', false],
    ['pagina.html', 'application/octet-stream', false],
    ['imagen.svg', 'application/octet-stream', false],
  ])('%s se publica como %s', (nombre, mime, enNavegador) => {
    expect(mimePorNombre(nombre)).toBe(mime);
    expect(seAbreEnNavegador(mime)).toBe(enNavegador);
  });
});
