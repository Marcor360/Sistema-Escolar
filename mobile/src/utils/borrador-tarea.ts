import { leerLocal, escribirLocal } from './persistencia-alumno';

export interface BorradorTarea {
  respuesta?: string;
  comentario?: string;
  modo?: 'ARCHIVO' | 'TEXTO';
}
const clave = (usuario: number, tarea: number) => `borrador.${usuario}.${tarea}`;
export async function leerBorrador(usuario: number, tarea: number): Promise<BorradorTarea | null> {
  const valor = await leerLocal(clave(usuario, tarea));
  if (!valor) return null;
  const { vence, borrador } = JSON.parse(valor);
  if (vence > Date.now()) return borrador;
  await guardarBorrador(usuario, tarea, null);
  return null;
}
export function guardarBorrador(usuario: number, tarea: number, borrador: BorradorTarea | null) {
  return escribirLocal(
    clave(usuario, tarea),
    borrador ? JSON.stringify({ vence: Date.now() + 86400000, borrador }) : null,
  );
}
