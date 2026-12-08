export function hayActualizacion(actual: string, publicada: unknown): boolean {
  const formato = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
  if (typeof publicada !== 'string' || !formato.test(actual) || !formato.test(publicada)) return false;
  const a = actual.split('.').map(Number);
  const p = publicada.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (p[i] !== a[i]) return p[i] > a[i];
  return false;
}
