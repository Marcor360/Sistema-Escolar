import { describe, expect, it } from "vitest";
import { crearAdjuntoEnMemoria } from "./adjunto-en-memoria";

const archivo = { uri: "file:///cache/tarea.pdf", name: "tarea.pdf", size: 10, lastModified: 0 };
describe("adjunto pendiente tras desbloqueo", () => {
  it("conserva un resultado que llega con la pantalla desmontada", () => {
    const memoria = crearAdjuntoEnMemoria();
    const completar = memoria.iniciar(7, 9);
    memoria.alBloquear(7);
    completar(archivo);
    expect(memoria.recuperar(7, 9)).toBeUndefined();
    memoria.alDesbloquear(7);
    expect(memoria.recuperar(8, 9)).toBeUndefined();
    expect(memoria.recuperar(7, 10)).toBeUndefined();
    expect(memoria.recuperar(7, 9)).toEqual(archivo);
    expect(memoria.recuperar(7, 9)).toBeUndefined();
  });

  it("notifica si el selector devuelve el archivo después del desbloqueo", () => {
    const memoria = crearAdjuntoEnMemoria();
    const completar = memoria.iniciar(7, 9);
    memoria.alBloquear(7);
    const vistos: unknown[] = [];
    const dejar = memoria.escuchar(() => vistos.push(memoria.recuperar(7, 9)));
    expect(vistos).toEqual([]);
    memoria.alDesbloquear(7);
    completar(archivo);
    expect(vistos).toEqual([archivo]);
    dejar();
  });

  it("descarta cancelaciones, resultados anteriores al cierre de sesión y selecciones vencidas", () => {
    let ahora = 0;
    const memoria = crearAdjuntoEnMemoria(() => ahora);
    const cancelada = memoria.iniciar(7, 9);
    memoria.alBloquear(7);
    cancelada();
    expect(memoria.recuperar(7, 9)).toBeUndefined();
    const cerrada = memoria.iniciar(7, 9);
    memoria.alBloquear(7);
    memoria.borrar();
    cerrada(archivo);
    expect(memoria.recuperar(7, 9)).toBeUndefined();
    const caducada = memoria.iniciar(7, 9);
    memoria.alBloquear(7);
    ahora = 5 * 60_000;
    caducada(archivo);
    expect(memoria.recuperar(7, 9)).toBeUndefined();
  });
});
