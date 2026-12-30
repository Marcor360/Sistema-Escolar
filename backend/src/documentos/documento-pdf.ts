import PDFDocument from 'pdfkit';
import { create } from 'qrcode';
import { join } from 'path';
import type { DocumentoEmitido } from '../entities';
import { Contenido, ContenidoConstancia, ContenidoKardex, fechaLarga, folio, TITULOS } from './contenido-documento';

const MARGEN = 48, ANCHO = 516, LIMITE_TABLA = 690, LADO_QR = 92, ALTO_CIERRE = 190;
const COLUMNAS = [{ titulo: 'Clave', ancho: 70 }, { titulo: 'Materia', ancho: 226 }, { titulo: 'Créditos', ancho: 55 }, { titulo: 'Tipo', ancho: 85 }, { titulo: 'Calificación', ancho: 80 }];

export function documentoPdf(documento: DocumentoEmitido, urlVerificacion: string, logo?: Buffer): Promise<Buffer> {
  const contenido = JSON.parse(documento.contenidoJson) as Contenido;
  const doc = new PDFDocument({ size: 'LETTER', margin: MARGEN, bufferPages: true, info: { Title: `${TITULOS[documento.tipo]} ${folio(documento)}` } });
  const partes: Buffer[] = [];
  const resultado = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (parte: Buffer) => partes.push(parte));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);
  });
  doc.font(join(__dirname, '../reportes/assets/OnestVariable.ttf'));
  encabezado(doc, documento, contenido, logo);
  if (documento.tipo === 'CONSTANCIA') constancia(doc, contenido as ContenidoConstancia);
  else kardex(doc, contenido as ContenidoKardex);
  cierre(doc, documento, urlVerificacion);
  pies(doc, `${folio(documento)} · ${contenido.alumno}`);
  doc.end();
  return resultado;
}

function encabezado(doc: PDFKit.PDFDocument, documento: DocumentoEmitido, c: Contenido, logo?: Buffer) {
  if (logo) { doc.image(logo, MARGEN, 40, { fit: [150, 55] }); doc.y = 108; }
  doc.fontSize(14).text(c.institucion, MARGEN).fontSize(10).text(c.plantel);
  doc.moveDown().fontSize(18).text(TITULOS[documento.tipo]);
  doc.fontSize(10).text(`Folio ${folio(documento)} · Emitido el ${fechaLarga(documento.createdAt)}`);
  if (documento.canceladoEn) doc.moveDown(0.5).fontSize(13).fillColor('#A3271C').text(`CANCELADO el ${fechaLarga(documento.canceladoEn)}`).fillColor('black');
  doc.moveDown(1.5);
}

function constancia(doc: PDFKit.PDFDocument, c: ContenidoConstancia) {
  const estudios = [c.plan ?? c.nivel, c.periodo].filter(Boolean).join(', ');
  doc.fontSize(12).text('A quien corresponda:').moveDown();
  doc.text(
    `Se hace constar que ${c.alumno}, con matrícula ${c.matricula}, está inscrito(a) en ${c.plantel}` +
    `${estudios ? `, en ${estudios}` : ''}, en el grupo ${c.grupo} del ciclo escolar ${c.ciclo}, ` +
    `que comprende del ${fechaLarga(c.fechaInicio)} al ${fechaLarga(c.fechaFin)}.`,
    { lineGap: 5 },
  );
  if (c.rvoe) doc.moveDown().text(`RVOE: ${c.rvoe}`);
  doc.moveDown().text('Se extiende la presente a petición de la persona interesada, para los fines que considere convenientes.', { lineGap: 5 });
}

function kardex(doc: PDFKit.PDFDocument, c: ContenidoKardex) {
  doc.fontSize(10).text(`Alumno: ${c.alumno}`).text(`Matrícula: ${c.matricula}`);
  if (c.plan) doc.text(`Plan de estudios: ${c.plan}`);
  if (c.rvoe) doc.text(`RVOE: ${c.rvoe}`);
  for (const ciclo of new Set(c.filas.map((f) => f.ciclo))) {
    // El título del ciclo no se separa de sus primeras filas.
    if (doc.y > LIMITE_TABLA - 80) doc.addPage();
    doc.moveDown().fontSize(11).text(`Ciclo ${ciclo}`, MARGEN).moveDown(0.3);
    filaTabla(doc, COLUMNAS.map((columna) => columna.titulo));
    for (const f of c.filas.filter((fila) => fila.ciclo === ciclo)) {
      if (doc.y > LIMITE_TABLA - 40) { doc.addPage(); filaTabla(doc, COLUMNAS.map((columna) => columna.titulo)); }
      filaTabla(doc, [f.clave, f.materia, f.creditos.toFixed(2), f.intento ? `Recursamiento ${f.intento}` : 'Ordinaria', `${f.calificacion} / ${f.escala}`]);
    }
  }
  if (doc.y > LIMITE_TABLA - 40) doc.addPage();
  doc.moveDown().fontSize(11).text(`Materias con resultado definitivo: ${c.materias}`, MARGEN).text(`Promedio general en base 10: ${c.promedio.toFixed(2)}`);
  doc.fontSize(8).text('Promedio simple con el último resultado definitivo de cada materia. Documento informativo; no sustituye al certificado de estudios.');
}

function filaTabla(doc: PDFKit.PDFDocument, valores: string[]) {
  doc.fontSize(9);
  const alto = Math.max(...valores.map((valor, i) => doc.heightOfString(valor, { width: COLUMNAS[i].ancho - 8 }))) + 8;
  const y = doc.y;
  let x = MARGEN;
  valores.forEach((valor, i) => {
    doc.rect(x, y, COLUMNAS[i].ancho, alto).lineWidth(0.5).stroke('#B9C0BA');
    doc.text(valor, x + 4, y + 4, { width: COLUMNAS[i].ancho - 8 });
    x += COLUMNAS[i].ancho;
  });
  doc.y = y + alto;
}

function cierre(doc: PDFKit.PDFDocument, documento: DocumentoEmitido, url: string) {
  if (doc.y + ALTO_CIERRE > doc.page.height - MARGEN) doc.addPage();
  doc.moveDown(4).fontSize(10).text('________________________________________', MARGEN, undefined, { align: 'center', width: ANCHO });
  doc.text('Sello y firma de Servicios Escolares', { align: 'center', width: ANCHO }).moveDown(1.5);
  const y = doc.y;
  dibujarQr(doc, url, MARGEN, y);
  const x = MARGEN + LADO_QR + 14, width = ANCHO - LADO_QR - 14;
  doc.fontSize(9).text('Comprueba este documento', x, y + 8, { width });
  doc.text('Escanea el código o abre la dirección. Los datos deben coincidir con los de este papel.', { width });
  doc.moveDown(0.4).fontSize(8).text(url, { width, link: url });
}

/** Folio y titular en cada hoja, para que no se mezclen páginas de documentos distintos. */
function pies(doc: PDFKit.PDFDocument, texto: string) {
  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    doc.fontSize(8).text(`${texto} · Página ${i + 1} de ${count}`, MARGEN, doc.page.height - 34, { width: ANCHO, align: 'center', lineBreak: false });
  }
}

/** QR en vectores: nítido al imprimir y sin imagen intermedia. Incluye el borde blanco que exige el lector. */
function dibujarQr(doc: PDFKit.PDFDocument, texto: string, x: number, y: number) {
  const { modules } = create(texto, { errorCorrectionLevel: 'M' });
  const borde = 4, modulo = LADO_QR / (modules.size + borde * 2);
  for (let fila = 0; fila < modules.size; fila++) {
    for (let columna = 0; columna < modules.size; columna++) {
      if (modules.get(fila, columna)) doc.rect(x + (columna + borde) * modulo, y + (fila + borde) * modulo, modulo, modulo);
    }
  }
  doc.fill('black');
}
