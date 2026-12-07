import type { InitialState, NavigationState } from '@react-navigation/native';
import { leerLocal, escribirLocal } from './persistencia-alumno';

const secciones = ["Inicio", "Materias", "Calificaciones", "Pagos", "Perfil", "Calendario", "Tramites"];
const vistas = ["pendientes", "asistencias", "tramites", "preferencias", "sesiones"];

export async function leerRutaAlumno(usuarioId: number): Promise<InitialState | undefined> {
  const texto = await leerLocal(`escolar_ruta_${usuarioId}`);
  if (!texto) return undefined;
  try {
    const { nombre, subruta, vista, pagina, tareaId, mes, cicloId } = JSON.parse(texto);
    if (!secciones.includes(nombre)) return undefined;
    if (nombre === "Materias" && subruta === "MisTareas")
      return {
        routes: [
          {
            name: nombre,
            state: {
              routes: [
                { name: "MisMaterias" },
                { name: "MisTareas", params: { pagina: positivo(pagina), tareaId: positivo(tareaId) } },
              ],
              index: 1,
            },
          },
        ],
      };
    if (nombre === "Perfil" && (subruta === "MisDocumentos" || subruta === "MiCarrera"))
      return {
        routes: [{ name: nombre, state: { routes: [{ name: "MiPerfil" }, { name: subruta }], index: 1 } }],
      };
    return {
      routes: [
        {
          name: nombre,
          ...(nombre === "Calendario" && { params: { mes: mesValido(mes), cicloId: positivo(cicloId) } }),
          ...(nombre === "Tramites" && vistas.includes(vista) && { params: { vista } }),
        },
      ],
    };
  } catch {
    return undefined;
  }
}

const positivo = (n: unknown) => (typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : undefined);
const mesValido = (m: unknown) => (typeof m === "string" && /^\d{4}-(0[1-9]|1[012])$/.test(m) ? m : undefined);
export async function guardarRutaAlumno(usuarioId: number, estado: NavigationState | undefined) {
  const ruta = estado?.routes[estado.index];
  if (!ruta || !secciones.includes(ruta.name)) return;
  const anidada = ruta.state;
  const subruta = anidada?.routes[anidada.index ?? 0]?.name;
  const vista = (ruta.params as { vista?: string } | undefined)?.vista;
  const parametros = anidada?.routes[anidada.index ?? 0]?.params as
    { pagina?: number; tareaId?: number } | undefined;
  const calendario = ruta.params as { mes?: string; cicloId?: number } | undefined;
  await escribirLocal(
    `escolar_ruta_${usuarioId}`,
    JSON.stringify({
      nombre: ruta.name,
      subruta,
      pagina: positivo(parametros?.pagina),
      tareaId: positivo(parametros?.tareaId),
      mes: mesValido(calendario?.mes),
      cicloId: positivo(calendario?.cicloId),
      vista: ruta.name === "Tramites" && vista && vistas.includes(vista) ? vista : undefined,
    }),
  );
}
