import { getStateFromPath, type LinkingOptions, type NavigatorScreenParams } from "@react-navigation/native";
import type { VistaSeguimientoAlumno } from "../recorrido-alumno";

export type MateriasAlumnoParamList = {
  MisMaterias: undefined;
  MisTareas: { pagina?: number; tareaId?: number } | undefined;
};
export type PerfilAlumnoParamList = {
  MiPerfil: undefined;
  MisDocumentos: undefined;
  MiCarrera: undefined;
};
export type PortalAlumnoParamList = {
  Inicio: undefined;
  Materias: NavigatorScreenParams<MateriasAlumnoParamList> | undefined;
  Calificaciones: undefined;
  Pagos: undefined;
  Perfil: NavigatorScreenParams<PerfilAlumnoParamList> | undefined;
  Calendario: { mes?: string; cicloId?: number } | undefined;
  Tramites: { vista?: VistaSeguimientoAlumno } | undefined;
};

const vistas = ["pendientes", "asistencias", "tramites", "preferencias", "sesiones"];
const positivo = (valor: string) => {
  const numero = Number(valor);
  return /^\d+$/.test(valor) && Number.isSafeInteger(numero) && numero > 0 ? numero : undefined;
};
const mesValido = (valor: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(valor) ? valor : undefined;

// Solo rutas locales y parámetros de contexto permitidos.
export function normalizarRutaPortal(ruta: string): string {
  const [path, consulta = ""] = ruta.split("#", 1)[0].split("?", 2);
  const limpia = "/" + path.replace(/^\/+|\/+$/g, "");
  const secciones = ["/", "/materias", "/materias/tareas", "/calificaciones", "/finanzas",
    "/calendario", "/tramites", "/perfil", "/perfil/mi-carrera", "/perfil/documentos"];
  if (!secciones.includes(limpia) && !vistas.some(vista => limpia === "/tramites/" + vista)) return "/";
  const entrada = new URLSearchParams(consulta);
  const salida = new URLSearchParams();
  if (limpia === "/materias/tareas") {
    for (const clave of ["pagina", "tareaId"]) {
      const valor = entrada.get(clave);
      if (valor !== null && positivo(valor) !== undefined) salida.set(clave, valor);
    }
  } else if (limpia === "/calendario") {
    const mes = entrada.get("mes"), ciclo = entrada.get("cicloId");
    if (mes !== null && mesValido(mes)) salida.set("mes", mes);
    if (ciclo !== null && positivo(ciclo) !== undefined) salida.set("cicloId", ciclo);
  }
  const query = salida.toString();
  return limpia + (query ? "?" + query : "");
}

export const enlacesPortalAlumno: LinkingOptions<PortalAlumnoParamList> = {
  prefixes: [],
  config: {
    screens: {
      Inicio: "",
      Materias: {
        path: "materias",
        initialRouteName: "MisMaterias",
        screens: {
          MisMaterias: "",
          MisTareas: { path: "tareas", parse: { pagina: positivo, tareaId: positivo } },
        },
      },
      Calificaciones: "calificaciones",
      Pagos: "finanzas",
      Calendario: { path: "calendario", parse: { mes: mesValido, cicloId: positivo } },
      Tramites: "tramites/:vista?",
      Perfil: {
        path: "perfil",
        initialRouteName: "MiPerfil",
        screens: { MiPerfil: "", MisDocumentos: "documentos", MiCarrera: "mi-carrera" },
      },
    },
  },
  getStateFromPath: (ruta, config) => getStateFromPath(normalizarRutaPortal(ruta), config),
};
