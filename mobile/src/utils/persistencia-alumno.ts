export async function leerLocal(clave: string) {
  return localStorage.getItem(clave);
}
export async function escribirLocal(clave: string, valor: string | null) {
  if (valor === null) localStorage.removeItem(clave);
  else localStorage.setItem(clave, valor);
}
