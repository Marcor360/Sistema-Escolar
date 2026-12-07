const test = require('node:test');
const assert = require('node:assert/strict');
const { prepararCambios } = require('./sync-release-version.cjs');
function fixture() {
  const f = {};
  for (const area of ['backend', 'web', 'mobile']) {
    f[area + '/package.json'] = JSON.stringify({ version: '1.42.3', name: area });
    f[area + '/package-lock.json'] = JSON.stringify({ version: '1.42.3', packages: { '': { version: '1.42.3' }, 'node_modules/demo': { version: '1.42.3' } } });
  }
  f['mobile/app.json'] = JSON.stringify({ expo: { version: '1.42.3', android: { versionCode: 5 }, ios: { buildNumber: '7' } } });
  f['README.md'] = '**Versión candidata: ' + String.fromCharCode(96) + '1.42.3' + String.fromCharCode(96) + '** · anterior\n';
  for (const [archivo, campo] of [['docs/BETA_ACEPTACION.json','puertas'], ['docs/UAT_MATRIZ_2026-10-15.json','escenarios']])
    f[archivo] = JSON.stringify({ version: '1.42.3', [campo]: [{ id: 'a', estado: 'aprobada', fecha: 'fecha', sha: 'sha', aprobadoPor: 'QA', evidencias: ['anterior'] }], confirmacionesSolicitante: { fechaRegistro: 'histórica' } });
  return f;
}
test('sincroniza diez archivos y conserva dependencias, códigos nativos y confirmaciones históricas', () => {
  const f = fixture(), resultado = prepararCambios(p => f[p], '1.42.4', 'Cambio coordinado.');
  assert.equal(Object.keys(resultado).length, 10);
  for (const area of ['backend','web','mobile']) {
    assert.equal(JSON.parse(resultado[area + '/package.json']).version, '1.42.4');
    const lock = JSON.parse(resultado[area + '/package-lock.json']);
    assert.equal(lock.version, '1.42.4');
    assert.equal(lock.packages[''].version, '1.42.4');
    assert.equal(lock.packages['node_modules/demo'].version, '1.42.3');
  }
  const app = JSON.parse(resultado['mobile/app.json']).expo;
  assert.equal(app.version, '1.42.4');
  assert.equal(app.android.versionCode, 5);
  assert.equal(app.ios.buildNumber, '7');
  const beta = JSON.parse(resultado['docs/BETA_ACEPTACION.json']);
  assert.deepEqual(beta.puertas[0], { id: 'a', estado: 'pendiente', evidencias: [] });
  assert.equal(beta.confirmacionesSolicitante.fechaRegistro, 'histórica');
  assert.match(resultado['README.md'], /1\.42\.4/);
});
test('rechaza versiones repetidas, inferiores, divergencia y alcance vacío', () => {
  const f = fixture();
  for (const v of ['1.42.3','1.42.2','1.42.4-beta.1']) assert.throws(() => prepararCambios(p => f[p], v, 'Cambio'));
  assert.throws(() => prepararCambios(p => f[p], '1.42.4', ''));
  f['mobile/app.json'] = JSON.stringify({ expo: { version: '1.42.2' } });
  assert.throws(() => prepararCambios(p => f[p], '1.42.4', 'Cambio'), /divergente/);
});
