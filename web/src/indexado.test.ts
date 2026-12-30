import { expect, it } from 'vitest';
import portalAdministrativo from '../index.html?raw';
import configAdministrativo from '../public/web.config?raw';
import robotsAdministrativo from '../public/robots.txt?raw';
import portalAlumno from '../../mobile/public/index.html?raw';
import configAlumno from '../../mobile/public/web.config?raw';
import robotsAlumno from '../../mobile/public/robots.txt?raw';

it.each([
  ['administrativo', portalAdministrativo, configAdministrativo, robotsAdministrativo],
  ['alumno', portalAlumno, configAlumno, robotsAlumno],
])('excluye el portal %s de los buscadores sin bloquear la lectura de la indicación', (_portal, html, config, robots) => {
  expect(html).toContain('<meta name="robots" content="noindex" />');
  expect(config).toContain('<add name="X-Robots-Tag" value="noindex" />');
  expect(robots).not.toMatch(/^Disallow:/m);
  expect(html).toContain('rel="apple-touch-icon"');
  expect(html).toContain('rel="manifest"');
});
