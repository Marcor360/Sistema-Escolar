import { encode } from 'uqr';

/** SVG propio: la clave nunca sale del navegador ni requiere una imagen externa. */
export function CodigoQr({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const { data, size } = encode(texto, { ecc: 'M', border: 4 });
  const trazo = data.flatMap((fila, y) => fila.flatMap((oscuro, x) => (oscuro ? [`M${x} ${y}h1v1h-1z`] : []))).join('');
  return (
    <svg className="codigo-qr" role="img" aria-label={etiqueta} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
      <path fill="#fff" d={`M0 0h${size}v${size}H0z`} />
      <path fill="#000" d={trazo} />
    </svg>
  );
}
