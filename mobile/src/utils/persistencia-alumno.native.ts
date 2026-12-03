import * as SecureStore from 'expo-secure-store';

// Cada escritura queda visible al completar todos sus fragmentos. SecureStore admite valores pequeños.
const pendientes = new Map<string, Promise<void>>();
export async function leerLocal(clave: string) {
  await pendientes.get(clave)?.catch(() => undefined);
  const indice = await SecureStore.getItemAsync(clave);
  if (!indice) return null;
  const { lado, total } = JSON.parse(indice);
  const partes = await Promise.all(
    Array.from({ length: total }, (_, i) => SecureStore.getItemAsync(clave + '.' + lado + '.' + i)),
  );
  return partes.some((p) => p === null) ? null : partes.join('');
}
export function escribirLocal(clave: string, valor: string | null) {
  const tarea = (pendientes.get(clave) ?? Promise.resolve())
    .catch(() => undefined)
    .then(async () => {
      if (pendientes.get(clave) !== tarea) return;
      const indice = await SecureStore.getItemAsync(clave);
      const previo = indice ? JSON.parse(indice) : null;
      const lado = previo?.lado === 1 ? 0 : 1;
      if (valor === null) await SecureStore.deleteItemAsync(clave);
      else {
        const caracteres = Array.from(valor);
        const total = Math.ceil(caracteres.length / 400);
        for (let i = 0; i < total; i++)
          await SecureStore.setItemAsync(
            clave + '.' + lado + '.' + i,
            caracteres.slice(i * 400, (i + 1) * 400).join(''),
          );
        await SecureStore.setItemAsync(clave, JSON.stringify({ lado, total }));
      }
      if (previo)
        for (let i = 0; i < previo.total; i++)
          await SecureStore.deleteItemAsync(clave + '.' + previo.lado + '.' + i);
    });
  pendientes.set(clave, tarea);
  const limpiar = () => {
    if (pendientes.get(clave) === tarea) pendientes.delete(clave);
  };
  void tarea.then(limpiar, limpiar);
  return tarea;
}
