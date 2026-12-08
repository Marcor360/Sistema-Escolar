/** La versión compilada de API no acredita disponibilidad en una tienda. */
export function versionPublicada(valor: string | undefined): string | null {
  const version = valor?.trim();
  return version && /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/.test(version) ? version : null;
}
