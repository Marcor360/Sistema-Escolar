// Usa el contrato institucional existente. Por defecto no conecta a ningún servidor.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

async function main() {
  const [archivo, modo, hashEsperado, ...extra] = process.argv.slice(2);
  if (!archivo || extra.length || (modo && !['--preview','--confirmar'].includes(modo)) ||
      (modo === '--confirmar' ? !/^[a-f0-9]{64}$/.test(hashEsperado ?? '') : hashEsperado))
    throw Error('Uso: node scripts/cargar-referencia-iua.cjs archivo.xlsx [--preview | --confirmar SHA256]');
  if (!/\.xlsx$/i.test(archivo) || fs.statSync(archivo).size > 5 * 1024 * 1024) throw Error('Adjunta XLSX de hasta 5 MB');
  const bytes = fs.readFileSync(archivo);
  const lote = createHash('sha256').update(bytes).digest('hex');
  const nombre = path.basename(archivo);
  const { leerInstitucionalIua, resumenIua } = require('../backend/dist/importaciones/institucional-iua.formato.js');
  const datos = await leerInstitucionalIua(bytes, nombre);
  console.log(JSON.stringify({ lote, ...resumenIua(datos), modo: modo ?? 'validacion-local' }, null, 2));
  if (!modo) return;
  if (modo === '--confirmar' && lote !== hashEsperado) throw Error('SHA256 diferente al archivo revisado');
  const url = new URL(process.env.IUA_API_URL ?? '');
  if (url.protocol !== 'https:' || url.pathname !== '/api' || url.username || url.password || url.search || url.hash)
    throw Error('IUA_API_URL debe ser HTTPS y terminar en /api');
  const token = process.env.IUA_ACCESS_TOKEN;
  if (!token || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) throw Error('Proporciona un token temporal SUPERADMIN en IUA_ACCESS_TOKEN');
  async function post(ruta, campos) {
    const form = new FormData();
    form.append('archivo', new Blob([bytes], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), nombre);
    for (const [k,v] of Object.entries(campos)) form.append(k, String(v));
    const resp = await fetch(url.href + '/importaciones/iua/' + ruta, { method:'POST', headers:{Authorization:'Bearer '+token},
      body:form, redirect:'error', signal:AbortSignal.timeout(120000) });
    if (!resp.ok) throw Error('API rechazó ' + ruta + ': HTTP ' + resp.status + '. Consulta los errores en el importador web.');
    return resp.json();
  }
  const preview = await post('preview', {});
  if (preview.lote !== lote || !/^[a-f0-9]{64}$/.test(preview.token ?? '') || !Number.isSafeInteger(preview.vence)) throw Error('Previsualización incompatible');
  if (modo === '--preview') { console.log('Previsualización remota válida. No se escribieron datos.'); return; }
  const resultado = await post('confirmar', { lote, vence:preview.vence, token:preview.token, confirmado:'true' });
  if (resultado.lote !== lote) throw Error('La API devolvió otro lote; verifica el estado antes de repetir');
  console.log(JSON.stringify({ lote, conteos:resultado.conteos, yaCargado:resultado.yaCargado }, null, 2));
}
main().catch(error => {
  const respuesta = typeof error?.getResponse === 'function' ? error.getResponse() : null;
  console.error(JSON.stringify({ error: respuesta?.message ?? error.message ?? 'Error de carga' }));
  process.exitCode = 1;
});
