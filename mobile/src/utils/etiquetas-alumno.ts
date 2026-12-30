/** Nombres legibles de los valores que devuelve la API. */
const ETIQUETAS: Readonly<Record<string, string>> = {
  PARTICIPACION: "Participación",
  TARDE: "Entregada tarde",
  JUSTIFICADA: "Falta justificada",
  FALTA: "Falta",
  PARCIAL: "Pago parcial",
  PASARELA: "Pago en línea",
  ACADEMICO: "Académico",
};

/** Un valor sin nombre propio se muestra como texto normal: ENTREGADA → Entregada. */
export function etiquetaAlumno(valor: string): string {
  const conocida = ETIQUETAS[valor];
  if (conocida) return conocida;
  if (!/^[A-Z_]+$/.test(valor)) return valor;
  const texto = valor.replaceAll("_", " ").toLowerCase();
  return texto[0].toUpperCase() + texto.slice(1);
}

export const etiquetaParcial = (parcial: number) => (parcial === 0 ? "Final" : `Parcial ${parcial}`);

export function etiquetaTamano(kb: number): string {
  return kb >= 1024 ? `${(kb / 1024).toLocaleString("es-MX", { maximumFractionDigits: 1 })} MB` : `${kb} KB`;
}
