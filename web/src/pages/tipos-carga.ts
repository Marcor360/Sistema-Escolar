export const AREAS_CARGA = ['Personas', 'Estructura académica', 'Finanzas'] as const;

interface TipoCarga { tipo: string; nombre: string; area: (typeof AREAS_CARGA)[number]; roles: string[]; ayuda: string }

const ESCOLAR = ['ADMINISTRATIVO', 'SUPERADMIN'];
const FINANZAS = ['FINANZAS', 'SUPERADMIN'];

/** En el orden en que conviene cargarlos: cada tipo usa registros de los anteriores. */
export const TIPOS_CARGA: TipoCarga[] = [
  { tipo: 'ALUMNOS', nombre: 'Alumnos', area: 'Personas', roles: FINANZAS, ayuda: 'Se registran los alumnos nuevos; los existentes se omiten y los incorrectos se descargan para corregir.' },
  { tipo: 'DOCENTES', nombre: 'Docentes', area: 'Personas', roles: ESCOLAR, ayuda: 'Crea la cuenta y el expediente de cada docente en sus planteles.' },
  { tipo: 'PERSONAL', nombre: 'Personal administrativo', area: 'Personas', roles: ['SUPERADMIN'], ayuda: 'Crea cuentas de Administrativo y Finanzas.' },
  { tipo: 'NIVELES', nombre: 'Niveles', area: 'Estructura académica', roles: ESCOLAR, ayuda: 'Primer paso de la estructura académica de cada plantel.' },
  { tipo: 'CARRERAS', nombre: 'Carreras y planes', area: 'Estructura académica', roles: ESCOLAR, ayuda: 'Cada carrera pertenece a un nivel del mismo plantel.' },
  { tipo: 'PERIODOS', nombre: 'Periodos', area: 'Estructura académica', roles: ESCOLAR, ayuda: 'Semestres, cuatrimestres o años de cada carrera en un ciclo. Las materias previstas en el plan se vinculan solas.' },
  { tipo: 'MATERIAS', nombre: 'Materias', area: 'Estructura académica', roles: ESCOLAR, ayuda: 'La clave identifica una materia del catálogo global; vincula sus planes y periodos después de importarla.' },
  { tipo: 'GRUPOS', nombre: 'Grupos', area: 'Estructura académica', roles: ESCOLAR, ayuda: 'Si indicas el contexto, completa nivel, carrera y periodo compatibles. Los grupos se crean sin materias, docentes ni alumnos.' },
  { tipo: 'ASIGNACIONES', nombre: 'Materias y docentes por grupo', area: 'Estructura académica', roles: ESCOLAR, ayuda: 'Asigna materias a los grupos y completa el docente donde falta. Nunca reemplaza a un docente ya asignado.' },
  { tipo: 'INSCRIPCIONES', nombre: 'Inscripciones', area: 'Estructura académica', roles: ESCOLAR, ayuda: 'Inscribe alumnos existentes en un grupo. No genera cargos.' },
  { tipo: 'CONCEPTOS', nombre: 'Conceptos de cobro', area: 'Finanzas', roles: FINANZAS, ayuda: 'El tipo de un concepto no puede cambiarse después de crearlo.' },
  { tipo: 'CARGOS', nombre: 'Cargos a alumnos', area: 'Finanzas', roles: FINANZAS, ayuda: 'Crea cuentas por cobrar que el alumno verá en su estado de cuenta. Las colegiaturas se generan desde Finanzas.' },
  { tipo: 'PAGOS', nombre: 'Pagos recibidos', area: 'Finanzas', roles: FINANZAS, ayuda: 'Registra pagos confirmados y descuenta el saldo de cada cargo. La plantilla incluye los cargos pendientes.' },
];
