const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { Readable } = require('node:stream');
const ExcelJS = require('exceljs');

async function ordenarFixtureStreaming(bytes, JSZip) {
  // ExcelJS puede emitir la hoja antes de cargar sus metadatos si los
  // archivos del ZIP se escriben fuera de orden. Solo ordenamos el fixture.
  const original = await JSZip.loadAsync(bytes);
  const ordenado = new JSZip();
  const metadatos = ['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml'];
  const entradas = Object.values(original.files).filter(entrada => !entrada.dir);
  for (const archivo of metadatos) assert.ok(original.file(archivo), `El fixture no contiene ${archivo}`);
  const primero = metadatos.map(archivo => original.file(archivo));
  for (const entrada of [...primero, ...entradas.filter(entrada => !metadatos.includes(entrada.name))]) {
    ordenado.file(entrada.name, await entrada.async('nodebuffer'), { createFolders: false });
  }
  return ordenado.generateAsync({ type: 'nodebuffer' });
}

async function verificar() {
  const excelRequire = createRequire(require.resolve('exceljs/package.json'));
  assert.equal(excelRequire('unzipper/package.json').version, '0.12.5');
  const libro = new ExcelJS.Workbook();
  libro.addWorksheet('Prueba').addRow(['Asignatura', 42]);
  const bytes = Buffer.from(await libro.xlsx.writeBuffer());
  const lectura = new ExcelJS.Workbook();
  await lectura.xlsx.load(bytes);
  assert.equal(lectura.getWorksheet('Prueba').getCell('A1').value, 'Asignatura');
  const bytesStreaming = await ordenarFixtureStreaming(bytes, excelRequire('jszip'));
  const lector = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from([bytesStreaming]), {
    worksheets: 'emit', sharedStrings: 'cache', styles: 'ignore', hyperlinks: 'ignore', entries: 'ignore',
  });
  const filas = [];
  for await (const hoja of lector) {
    assert.equal(hoja.name, 'Prueba');
    for await (const fila of hoja) filas.push([fila.getCell(1).value, fila.getCell(2).value]);
  }
  assert.deepEqual(filas, [['Asignatura', 42]]);
  process.stdout.write('ExcelJS: lectura y escritura XLSX, streaming y unzipper corregido verificados.\n');
}
verificar().catch(error => { process.stderr.write(String(error) + '\n'); process.exitCode = 1; });
