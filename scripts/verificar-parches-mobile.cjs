const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const requireMobile = createRequire(resolve(__dirname, '../mobile/package.json'));
const forge = requireMobile('node-forge');
const requireCertificados = createRequire(requireMobile.resolve('@expo/code-signing-certificates'));
assert.equal(requireCertificados('node-forge/package.json').version, '1.4.1-escolar.0');
assert.equal(requireMobile('node-forge/package.json').version, '1.4.1-escolar.0');
const keys = forge.pki.rsa.generateKeyPair({ bits: 1024, e: 65537 });
const md = forge.md.sha256.create().update('regresión escolar'); const digest = md.digest().getBytes();
assert.equal(keys.publicKey.verify(digest, keys.privateKey.sign(md)), true);
const a = forge.asn1; const u = a.Class.UNIVERSAL; const t = a.Type;
const algoritmo = [a.create(u, t.OID, false, a.oidToDer(forge.pki.oids.sha256).getBytes()), a.create(u, t.NULL, false, '')];
function firmar(extra, parametros = algoritmo) {
  const info = a.create(u, t.SEQUENCE, true, [a.create(u, t.SEQUENCE, true, [...parametros, ...extra]), a.create(u, t.OCTETSTRING, false, digest)]);
  return keys.privateKey.sign(a.toDer(info).getBytes(), 'NONE');
}
assert.equal(keys.publicKey.verify(digest, firmar([])), true);
assert.equal(keys.publicKey.verify(digest, firmar([], algoritmo.slice(0, 1))), true);
assert.throws(() => keys.publicKey.verify(digest, firmar([a.create(u, t.OCTETSTRING, false, 'garbage')])), /valid RSASSA/);
assert.throws(() => keys.publicKey.verify(digest, firmar([a.create(u, t.NULL, false, '')])), /valid RSASSA/);
console.log('Parche móvil: firmas válidas aceptadas; DigestAlgorithm adulterado rechazado.');
