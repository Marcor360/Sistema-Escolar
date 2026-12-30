export const MAX_LOGO_PDF_BYTES = 3 * 1024 * 1024;

/** Indica si la parte visible del logo es tan clara que se perdería sobre papel blanco. */
export function esLogoClaro(pixeles: Uint8ClampedArray): boolean {
  let luz = 0;
  let opacidad = 0;
  for (let i = 0; i < pixeles.length; i += 4) {
    const alfa = pixeles[i + 3];
    luz += alfa * (0.2126 * pixeles[i] + 0.7152 * pixeles[i + 1] + 0.0722 * pixeles[i + 2]);
    opacidad += alfa;
  }
  return opacidad > 0 && luz / opacidad > 200;
}

/** PNG para documentos impresos; los logos claros se guardan sobre `fondo`. */
export async function crearLogoPdfPng(archivo: File, fondo: string): Promise<File> {
  if (archivo.size <= 0 || archivo.size > 20 * 1024 * 1024) {
    throw new Error('El logo original no puede superar los 20 MB.');
  }
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('No se pudo decodificar el logotipo original.'));
      img.src = url;
    });
    if (!imagen.naturalWidth || !imagen.naturalHeight || imagen.naturalWidth * imagen.naturalHeight > 50_000_000) {
      throw new Error('Las dimensiones del logo superan el límite permitido.');
    }
    const canvas = document.createElement('canvas');
    const dimensionMaxima = 768;
    const escala = Math.min(1, dimensionMaxima / Math.max(imagen.naturalWidth, imagen.naturalHeight));
    canvas.width = Math.max(1, Math.round(imagen.naturalWidth * escala));
    canvas.height = Math.max(1, Math.round(imagen.naturalHeight * escala));
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('Tu navegador no permite procesar el logo para PDF.');
    contexto.drawImage(imagen, 0, 0, canvas.width, canvas.height);
    if (esLogoClaro(contexto.getImageData(0, 0, canvas.width, canvas.height).data)) {
      const { width: ancho, height: alto } = canvas;
      const margen = Math.round(Math.max(ancho, alto) * 0.06);
      canvas.width = ancho + margen * 2; // Cambiar el tamaño vacía el lienzo.
      canvas.height = alto + margen * 2;
      contexto.fillStyle = fondo;
      contexto.fillRect(0, 0, canvas.width, canvas.height);
      contexto.drawImage(imagen, margen, margen, ancho, alto);
    }
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(resultado => resultado?.type === 'image/png'
        ? resolve(resultado)
        : reject(new Error('No se pudo convertir el logotipo a PNG.')), 'image/png');
    });
    if (png.size < 1 || png.size > MAX_LOGO_PDF_BYTES) {
      throw new Error('El PNG del logo supera los 3 MB; utiliza una imagen con menos detalle.');
    }
    return new File([png], 'logo-pdf.png', { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(url);
  }
}
