import type { DocumentPickerAsset } from "expo-document-picker";

const LIMITE_ADJUNTO_MS = 5 * 60_000;
type Seleccion = { usuario: number; tarea: number; vence: number; archivo?: DocumentPickerAsset };
export function crearAdjuntoEnMemoria(ahora: () => number = Date.now) {
  let actual: Seleccion | undefined;
  let conservadaPorBloqueo = false;
  let autorizadaTrasBloqueo = false;
  const suscriptores = new Set<() => void>();
  function vigente() {
    if (actual && ahora() >= actual.vence) {
      actual = undefined;
      conservadaPorBloqueo = false;
    }
    return actual;
  }
  return {
    iniciar(usuario: number, tarea: number) {
      const seleccion: Seleccion = { usuario, tarea, vence: ahora() + LIMITE_ADJUNTO_MS };
      actual = seleccion;
      conservadaPorBloqueo = false;
      autorizadaTrasBloqueo = false;
      return (archivo?: DocumentPickerAsset) => {
        if (vigente() !== seleccion) return;
        if (!archivo) { actual = undefined; return; }
        seleccion.archivo = archivo;
        if (autorizadaTrasBloqueo) for (const avisar of suscriptores) avisar();
      };
    },
    alBloquear(usuario: number) {
      conservadaPorBloqueo = vigente()?.usuario === usuario;
      autorizadaTrasBloqueo = false;
    },
    alDesbloquear(usuario: number) { autorizadaTrasBloqueo = conservadaPorBloqueo && vigente()?.usuario === usuario; },
    recuperar(usuario: number, tarea: number) {
      const seleccion = vigente();
      if (!autorizadaTrasBloqueo || seleccion?.usuario !== usuario || seleccion.tarea !== tarea || !seleccion.archivo) return;
      actual = undefined;
      conservadaPorBloqueo = false;
      autorizadaTrasBloqueo = false;
      return seleccion.archivo;
    },
    escuchar(avisar: () => void) {
      suscriptores.add(avisar);
      return () => { suscriptores.delete(avisar); };
    },
    descartar(usuario: number, tarea: number) {
      const seleccion = vigente();
      if (seleccion?.usuario === usuario && seleccion.tarea === tarea) this.borrar();
    },
    borrar() { actual = undefined; conservadaPorBloqueo = false; autorizadaTrasBloqueo = false; },
  };
}
