// Prepara una candidata coordinada; no publica ni cambia códigos nativos.
const fs = require('node:fs');
const path = require('node:path');
const { validar } = require('./check-pr-version.cjs');
const raiz = path.resolve(__dirname, '..');
const areas = ['backend', 'web', 'mobile'];
const archivos = [...areas.flatMap(a => [a + '/package.json', a + '/package-lock.json']),
  'mobile/app.json', 'README.md', 'docs/BETA_ACEPTACION.json', 'docs/UAT_MATRIZ_2026-10-15.json'];
const serializar = j => JSON.stringify(j, null, 2) + '\n';

function prepararCambios(leer, version, alcance) {
  if (typeof alcance !== 'string' || !alcance.trim() || /[\r\n]/.test(alcance)) throw Error('Indica el alcance en una línea');
  const contenido = Object.fromEntries(archivos.map(a => [a, leer(a)]));
  const actual = JSON.parse(contenido['backend/package.json']).version;
  validar(version, actual);
  const cambios = {};
  for (const area of areas) for (const nombre of ['package.json', 'package-lock.json']) {
    const archivo = area + '/' + nombre;
    const datos = JSON.parse(contenido[archivo]);
    if (datos.version !== actual || (nombre === 'package-lock.json' && datos.packages?.['']?.version !== actual))
      throw Error('Versión inicial divergente: ' + archivo);
    datos.version = version;
    if (nombre === 'package-lock.json') datos.packages[''].version = version;
    cambios[archivo] = serializar(datos);
  }
  const app = JSON.parse(contenido['mobile/app.json']);
  if (app.expo?.version !== actual) throw Error('Versión inicial divergente: mobile/app.json');
  app.expo.version = version;
  cambios['mobile/app.json'] = serializar(app);
  const comilla = String.fromCharCode(96);
  const marca = '**Versión candidata: ' + comilla + actual + comilla + '**';
  const lineas = contenido['README.md'].split('\n');
  const indices = lineas.map((l, i) => l.startsWith(marca) ? i : -1).filter(i => i >= 0);
  if (indices.length !== 1) throw Error('No se encuentra una versión candidata única en README');
  lineas[indices[0]] = '**Versión candidata: ' + comilla + version + comilla + '** · ' + alcance.trim() + ' CI, UAT y despliegue pendientes.';
  cambios['README.md'] = lineas.join('\n');
  for (const [archivo, campo] of [['docs/BETA_ACEPTACION.json','puertas'], ['docs/UAT_MATRIZ_2026-10-15.json','escenarios']]) {
    const datos = JSON.parse(contenido[archivo]);
    if (datos.version !== actual || !Array.isArray(datos[campo])) throw Error('Versión o estructura inicial divergente: ' + archivo);
    datos.version = version;
    datos.alcance = 'Candidata ' + version + '. ' + alcance.trim();
    datos[campo] = datos[campo].map(({ fecha, sha, aprobadoPor, ...registro }) => ({ ...registro, estado: 'pendiente', evidencias: [] }));
    cambios[archivo] = serializar(datos);
  }
  return cambios;
}

if (require.main === module) {
  try {
    const [version, alcance, ...extra] = process.argv.slice(2);
    if (!version || !alcance || extra.length) throw Error('Uso: node scripts/sync-release-version.cjs X.Y.Z "Alcance de la entrega"');
    const cambios = prepararCambios(a => fs.readFileSync(path.join(raiz, a), 'utf8'), version, alcance);
    for (const [archivo, contenido] of Object.entries(cambios)) fs.writeFileSync(path.join(raiz, archivo), contenido, 'utf8');
    process.stdout.write('Versión ' + version + ' preparada en ' + Object.keys(cambios).length + ' archivos. Revisa git diff; no se publicó ni compiló nada.\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
module.exports = { prepararCambios };
