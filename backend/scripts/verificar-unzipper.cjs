const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const ExcelJS = require('exceljs');

async function verificar() {
  const excelRequire = createRequire(require.resolve('exceljs/package.json'));
  assert.equal(excelRequire('unzipper/package.json').version, '0.12.5');
  const libro = new ExcelJS.Workbook();
  libro.addWorksheet('Prueba').addRow(['Asignatura', 42]);
  const bytes = Buffer.from(await libro.xlsx.writeBuffer());
  const lectura = new ExcelJS.Workbook();
  await lectura.xlsx.load(bytes);
  assert.equal(lectura.getWorksheet('Prueba').getCell('A1').value, 'Asignatura');
  assert.equal(lectura.getWorksheet('Prueba').getCell('B1').value, 42);
  process.stdout.write('ExcelJS: lectura y escritura XLSX con unzipper corregido verificadas.\n');
}
verificar().catch(error => { process.stderr.write(String(error) + '\n'); process.exitCode = 1; });
