export const CLAVE_GUIA_ALUMNO = "iua_guia_alumno_v1_";
export type PantallaAlumno = 'Inicio' | 'Materias' | 'Calificaciones' | 'Pagos' | 'Perfil' | 'Calendario' | 'Tramites';
export type VistaSeguimientoAlumno = 'pendientes' | 'asistencias' | 'tramites' | 'preferencias' | 'sesiones';
export interface PasoAlumno {
  titulo: string; pantalla: PantallaAlumno; descripcion: string; comprobar: string;
  subpantalla?: 'MisMaterias' | 'MisTareas'; vista?: VistaSeguimientoAlumno;
}
export const pasosAlumno: PasoAlumno[] = [
  {
    titulo: "Tu inicio y pendientes",
    pantalla: "Inicio" as const,
    descripcion:
      "Aquí ves primero lo que tienes pendiente: tareas, cargos, trámites y boletas. Toca un pendiente para ir directo a él.",
    comprobar:
      "Más abajo están los servicios, tus avisos y los próximos eventos.",
  },
  {
    titulo: "Calendario y asistencias propias",
    pantalla: "Calendario",
    descripcion:
      "Consulta las fechas del mes o de todo el ciclo. Tus asistencias están en Inicio, en Mis asistencias.",
    comprobar:
      "Tu maestro captura las asistencias; si ves un error, pídele que lo revise.",
  },
  {
    titulo: "Materias y temarios",
    pantalla: "Materias",
    subpantalla: "MisMaterias",
    descripcion:
      "Abre una materia para consultar sus temas y materiales. Usa Ver y entregar mis tareas para las actividades. Necesitas internet para abrir archivos.",
    comprobar:
      "Si un archivo ya no abre, vuelve a tocarlo desde la app.",
  },
  {
    titulo: "Entregar una actividad",
    pantalla: "Materias",
    subpantalla: "MisTareas",
    descripcion:
      "Abre la tarea y lee las instrucciones. Usa Cargar archivo y luego Entregar archivo, o escribe tu respuesta. Al terminar aparecerá en Entregadas.",
    comprobar: "Esta guía no envía tareas ni adjunta archivos por ti.",
  },
  {
    titulo: "Consultar calificaciones",
    pantalla: "Calificaciones" as const,
    descripcion:
      "Consulta tus parciales y boletas disponibles por ciclo. Una nota pendiente no es cero; la app no cambia reglas de evaluación.",
    comprobar:
      "Verifica el ciclo e inscripción de la boleta antes de descargarla.",
  },
  {
    titulo: "Revisar estado de cuenta",
    pantalla: "Pagos" as const,
    descripcion:
      "Distingue cargos, pagos aplicados y saldo. Consulta la ficha o instrucciones vigentes; tener un comprobante no significa que el depósito ya esté aplicado.",
    comprobar:
      "Conserva el comprobante y solicita revisión a Finanzas cuando corresponda.",
  },
  {
    titulo: "Solicitudes y seguimiento",
    pantalla: "Tramites",
    vista: "tramites",
    descripcion:
      "En Ventanilla de trámites elige el tipo y describe tu solicitud. Revisa folio, estado e historial.",
    comprobar:
      "Solo puedes cancelar antes de que se atienda. Resolver no emite automáticamente un documento oficial.",
  },
  {
    titulo: "Preferencias y sesiones",
    pantalla: "Tramites",
    vista: "preferencias",
    descripcion:
      "Elige qué avisos recibir y revisa en qué dispositivos está abierta tu cuenta. También llegas desde Mi perfil.",
    comprobar:
      "La consulta siempre corresponde a tu cuenta; no se muestra información de otros alumnos.",
  },
  {
    titulo: "Perfil, documentos y ayuda",
    pantalla: "Perfil" as const,
    descripcion:
      "Revisa tus datos, documentos y ajustes de acceso. Cierra sesión en dispositivos compartidos. Desde aquí puedes repetir este recorrido.",
    comprobar:
      "La app es exclusiva del alumno y no contiene herramientas de personal.",
  },
];
const oyentes = new Set<() => void>();
export function repetirRecorridoAlumno() {
  oyentes.forEach((f) => f());
}
export function escucharRecorridoAlumno(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}
