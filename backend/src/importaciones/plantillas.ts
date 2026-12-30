import * as ExcelJS from 'exceljs';
import { TIPOS_IMPORTACION } from './importaciones.dto';
import { CABECERAS } from './importaciones.service';
import { COLUMNAS_LOTE } from './cargas-lote';

export type TipoPlantilla = (typeof TIPOS_IMPORTACION)[number];

export const COLUMNAS_PLANTILLA: Record<TipoPlantilla, string[]> = {
  ALUMNOS: CABECERAS.ALUMNOS.filter((campo) => campo !== 'email'),
  DOCENTES: CABECERAS.DOCENTES,
  PERSONAL: CABECERAS.PERSONAL,
  INSCRIPCIONES: CABECERAS.INSCRIPCIONES,
  MATERIAS: CABECERAS.MATERIAS,
  GRUPOS: CABECERAS.GRUPOS,
  ...COLUMNAS_LOTE,
};

const OBLIGATORIOS: Record<TipoPlantilla, readonly string[]> = {
  ALUMNOS: ['correoInstitucional', 'correoProveedor', 'nombre', 'apellidoPaterno', 'apellidoMaterno', 'matricula', 'plantelId', 'curp'],
  DOCENTES: ['email', 'nombre', 'apellidoPaterno', 'apellidoMaterno', 'numEmpleado', 'plantelIds'],
  PERSONAL: ['email', 'nombre', 'apellidoPaterno', 'apellidoMaterno', 'roles', 'plantelIds'],
  INSCRIPCIONES: ['matricula', 'grupoId'],
  MATERIAS: ['clave', 'nombre'],
  GRUPOS: ['plantelId', 'cicloId', 'nombre'],
  NIVELES: ['plantelId', 'clave', 'nombre'],
  CARRERAS: ['plantelId', 'nivelId', 'clave', 'nombre', 'versionPlan'],
  PERIODOS: ['plantelId', 'carreraId', 'cicloId', 'clave', 'nombre', 'tipo', 'numero'],
  ASIGNACIONES: ['grupoId', 'materiaClave'],
  CONCEPTOS: ['clave', 'nombre', 'tipo'],
  CARGOS: ['matricula', 'conceptoClave'],
  PAGOS: ['cargoId', 'matricula', 'monto', 'metodo', 'fechaPago'],
};

/** Valores fijos; las columnas de catálogo reciben sus opciones al descargar la plantilla. */
const LISTAS_FIJAS: Partial<Record<TipoPlantilla, Record<string, string[]>>> = {
  ALUMNOS: { correoProveedor: ['Microsoft 365', 'GoDaddy'] },
  DOCENTES: { correoProveedor: ['Microsoft 365', 'GoDaddy'], cedulaPendiente: ['true', 'false'] },
  PERSONAL: { correoProveedor: ['Microsoft 365', 'GoDaddy'] },
  MATERIAS: { tipo: ['OBLIGATORIA', 'OPTATIVA', 'ADICIONAL', 'COMPLEMENTARIA'] },
  GRUPOS: { turno: ['MATUTINO', 'VESPERTINO'] },
  PERIODOS: { tipo: ['ANUAL', 'SEMESTRAL', 'CUATRIMESTRAL'] },
  CONCEPTOS: { tipo: ['INSCRIPCION', 'OTRO', 'COLEGIATURA'], aplicaRecargo: ['SI', 'NO'] },
  PAGOS: { metodo: ['EFECTIVO', 'TRANSFERENCIA', 'TARJETA'] },
};

const DESCRIPCIONES: Record<TipoPlantilla, Record<string, string>> = {
  NIVELES: {
    plantelId: 'Plantel activo autorizado para tu cuenta.', clave: 'Clave única dentro del plantel, máximo 20 caracteres.',
    nombre: 'Nombre del nivel, por ejemplo Licenciatura. Máximo 120 caracteres.',
  },
  CARRERAS: {
    plantelId: 'Plantel activo autorizado para tu cuenta.', nivelId: 'Nivel activo del mismo plantel. Si no aparece, carga primero los niveles.',
    clave: 'Clave de la carrera, máximo 20 caracteres.', nombre: 'Nombre de la carrera, máximo 120 caracteres.',
    versionPlan: 'Versión del plan de estudios, por ejemplo 2024. Máximo 40 caracteres.',
  },
  PERIODOS: {
    plantelId: 'Plantel activo autorizado para tu cuenta.', carreraId: 'Carrera o plan activo del mismo plantel. Si no aparece, carga primero las carreras.',
    cicloId: 'Ciclo activo o en preparación.', clave: 'Clave única dentro de la carrera y el ciclo, máximo 20 caracteres.',
    nombre: 'Nombre del periodo, por ejemplo Primer semestre.', tipo: 'ANUAL, SEMESTRAL o CUATRIMESTRAL; debe coincidir con el plan de estudios.',
    numero: 'Número del periodo dentro del plan: 1, 2, 3…', fechaInicio: 'Fecha AAAA-MM-DD dentro del ciclo. Si la indicas, completa también fechaFin.',
    fechaFin: 'Fecha AAAA-MM-DD dentro del ciclo.',
  },
  ASIGNACIONES: {
    grupoId: 'Grupo activo de un ciclo activo o en preparación.', materiaClave: 'Clave de una materia activa del catálogo.',
    numEmpleado: 'Número de empleado del docente, asignado al plantel del grupo. Vacío deja la materia sin docente. Si la materia ya está en el grupo sin docente, se completa.',
  },
  CONCEPTOS: {
    clave: 'Clave única, máximo 20 caracteres.', nombre: 'Nombre del concepto, máximo 120 caracteres.',
    tipo: 'INSCRIPCION, OTRO o COLEGIATURA. El tipo no puede cambiarse después.', montoBase: 'Importe sugerido, por ejemplo 1500.50. Vacío utiliza cero.',
    aplicaRecargo: 'SI o NO; vacío utiliza NO.',
  },
  CARGOS: {
    matricula: 'Matrícula existente del alumno.', conceptoClave: 'Clave de un concepto activo. Las colegiaturas se generan desde Finanzas.',
    descripcion: 'Texto que verá el alumno, máximo 200 caracteres. Vacío utiliza el nombre del concepto.', monto: 'Importe del cargo. Vacío utiliza el monto del concepto.',
    descuento: 'Importe a descontar, no porcentaje. No puede exceder el monto.', cicloId: 'Ciclo al que corresponde el cargo.',
    periodo: 'Mes en formato AAAA-MM, por ejemplo 2027-01.', fechaVencimiento: 'Fecha AAAA-MM-DD.',
  },
  PAGOS: {
    cargoId: 'Cargo con saldo pendiente. La lista muestra matrícula, descripción y saldo.', matricula: 'Matrícula del alumno del cargo; se usa para comprobar que el pago es correcto.',
    monto: 'Importe recibido; no puede exceder el saldo.', metodo: 'EFECTIVO, TRANSFERENCIA o TARJETA.', fechaPago: 'Fecha AAAA-MM-DD en que se recibió; no puede ser futura.',
    referencia: 'Folio o referencia, máximo 60 caracteres. Obligatoria en transferencias.',
  },
  MATERIAS: {
    clave: 'Clave única del catálogo. Las claves existentes, incluidas las inactivas, se omiten sin modificarse.',
    nombre: 'Nombre de la materia, máximo 120 caracteres.', creditos: 'Entero mayor o igual a cero; vacío utiliza cero.',
    tipo: 'Opcional: OBLIGATORIA, OPTATIVA, ADICIONAL o COMPLEMENTARIA.', descripcion: 'Descripción opcional de hasta 300 caracteres.',
  },
  GRUPOS: {
    plantelId: 'ID de plantel activo autorizado para tu cuenta.', cicloId: 'ID de ciclo en preparación o activo.',
    nombre: 'Nombre del grupo, máximo 40 caracteres; único por plantel y ciclo, incluidos grupos inactivos.',
    grado: 'Grado opcional, máximo 20 caracteres.', turno: 'MATUTINO o VESPERTINO; vacío conserva el valor sin especificar.',
    nivelId: 'Opcional. Si completas el contexto, debes proporcionar también carreraId y periodoAcademicoId.',
    carreraId: 'ID de carrera o plan activo del mismo nivel y plantel.', periodoAcademicoId: 'ID de periodo activo del mismo plan, plantel y ciclo. La carga no asigna materias ni inscribe alumnos.',
  },
  ALUMNOS: {
    correoInstitucional: 'Obligatorio. Correo único para ingresar al sistema y recibir activación. En archivos antiguos también se admite la cabecera email.',
    correoPersonal: 'Opcional. Correo personal de contacto, separado del institucional. No se usa para iniciar sesión ni recibir códigos de acceso.',
    correoProveedor: 'Obligatorio por alumno. Selecciona Microsoft 365 o GoDaddy. En blanco se rechaza esa fila.',
    email: 'Columna heredada opcional para CSV antiguos; utiliza correoInstitucional en las plantillas nuevas.',
    nombre: 'Primer nombre obligatorio del alumno. Los archivos anteriores también pueden incluir aquí nombres compuestos.',
    segundoNombre: 'Segundo nombre opcional. Se guarda por separado, sin modificar el primer nombre.',
    apellidoPaterno: 'Primer apellido del alumno.',
    apellidoMaterno: 'Segundo apellido, si corresponde.',
    matricula: 'Matrícula única, solo identificador; conserva ceros iniciales. No es una contraseña. El alumno solicita un código privado de activación por correo y establece su propia contraseña; sin correo operativo el acceso permanece pendiente.',
    plantelId: 'ID numérico de un plantel activo al que tienes acceso.',
    curp: 'CURP de 18 caracteres; conserva letras y números exactamente.',
    fechaNacimiento: 'Fecha como texto AAAA-MM-DD, por ejemplo 2026-01-30.',
    telefono: 'Teléfono como texto, para no perder ceros iniciales.',
    tutorNombre: 'Nombre completo de la persona tutora.',
    tutorTelefono: 'Teléfono de la persona tutora, como texto.',
    direccion: 'Dirección del alumno; dato opcional.',
  },
  DOCENTES: {
    email: 'Correo único de la persona docente.',
    correoProveedor: 'Opcional. Microsoft 365 o GoDaddy; vacío utiliza GoDaddy.',
    nombre: 'Primer nombre.',
    segundoNombre: 'Segundo nombre opcional.',
    apellidoPaterno: 'Primer apellido.',
    apellidoMaterno: 'Segundo apellido, si corresponde.',
    numEmpleado: 'Número de empleado único, tratado como texto.',
    plantelIds: 'IDs de planteles activos, separados por punto y coma: 1;2. Usa IDs reales.',
    cedulaProfesional: 'Cédula profesional como texto, si corresponde.',
    cedulaPendiente: 'true si la cédula está en trámite; vacío o false si ya se cuenta con ella.',
    especialidad: 'Especialidad docente, si corresponde.',
    telefono: 'Teléfono como texto.',
  },
  PERSONAL: {
    email: 'Correo único de la persona.',
    correoProveedor: 'Opcional. Microsoft 365 o GoDaddy; vacío utiliza GoDaddy.',
    nombre: 'Primer nombre.',
    segundoNombre: 'Segundo nombre opcional.',
    apellidoPaterno: 'Primer apellido.',
    apellidoMaterno: 'Segundo apellido, si corresponde.',
    roles: 'ADMINISTRATIVO o FINANZAS; si son ambos, separados por punto y coma.',
    plantelIds: 'IDs de planteles activos, separados por punto y coma: 1;2. Usa IDs reales.',
    telefono: 'Teléfono como texto.',
  },
  INSCRIPCIONES: {
    matricula: 'Matrícula existente del alumno activo en el plantel del grupo.',
    grupoId: 'ID numérico de un grupo configurable del ciclo correspondiente.',
  },
};

const CAMPOS_TEXTO = new Set([
  'email', 'correoInstitucional', 'correoPersonal', 'correoProveedor', 'nombre', 'segundoNombre', 'apellidoPaterno', 'apellidoMaterno', 'matricula', 'curp',
  'fechaNacimiento', 'telefono', 'tutorNombre', 'tutorTelefono', 'direccion',
  'clave', 'grado', 'turno', 'descripcion', 'tipo',
  'numEmpleado', 'plantelIds', 'cedulaProfesional', 'especialidad', 'roles',
  'versionPlan', 'fechaInicio', 'fechaFin', 'fechaVencimiento', 'fechaPago', 'periodo', 'materiaClave', 'conceptoClave', 'referencia', 'metodo',
]);

interface ReglaLista { type: 'list'; allowBlank: boolean; formulae: string[]; showErrorMessage: boolean; errorTitle?: string; error?: string }

/** Las listas de catálogo sugieren sin bloquear, porque algunas columnas admiten varios valores o solo el ID. */
function agregarListas(libro: ExcelJS.Workbook, hoja: ExcelJS.Worksheet, tipo: TipoPlantilla, opciones: Record<string, string[]>) {
  // ExcelJS soporta rangos de validación, aunque su tipo público omite el registro de reglas.
  const { dataValidations } = hoja as unknown as { dataValidations: { add: (rango: string, regla: ReglaLista) => void } };
  const validar = (campo: string, regla: Pick<ReglaLista, 'formulae' | 'showErrorMessage' | 'errorTitle' | 'error'>) => {
    const { letter } = hoja.getColumn(COLUMNAS_PLANTILLA[tipo].indexOf(campo) + 1);
    dataValidations.add(`${letter}2:${letter}501`, { type: 'list', allowBlank: !OBLIGATORIOS[tipo].includes(campo), ...regla });
  };
  for (const [campo, valores] of Object.entries(LISTAS_FIJAS[tipo] ?? {})) {
    validar(campo, { formulae: [`"${valores.join(',')}"`], showErrorMessage: true, errorTitle: 'Valor incorrecto', error: `Selecciona de la lista: ${valores.join(', ')}.` });
  }
  const campos = Object.keys(opciones);
  if (!campos.length) return;
  const catalogos = libro.addWorksheet('Catalogos', { views: [{ state: 'frozen', ySplit: 1 }] });
  campos.forEach((campo, indice) => {
    const columna = catalogos.getColumn(indice + 1);
    columna.values = [campo, ...opciones[campo]];
    columna.width = 60;
    if (opciones[campo].length) validar(campo, { formulae: [`Catalogos!$${columna.letter}$2:$${columna.letter}$${opciones[campo].length + 1}`], showErrorMessage: false });
  });
  catalogos.getRow(1).font = { bold: true };
}

/** `opciones` son los valores reales por columna; sin ellas la plantilla sigue siendo válida. */
export function crearPlantillaImportacion(tipo: TipoPlantilla, opciones: Record<string, string[]> = {}): ExcelJS.Workbook {
  const libro = new ExcelJS.Workbook();
  const columnas = COLUMNAS_PLANTILLA[tipo];
  const hoja = libro.addWorksheet(tipo, { views: [{ state: 'frozen', ySplit: 1, activeCell: 'A2' }] });
  hoja.addRow(columnas);
  hoja.autoFilter = { from: 'A1', to: hoja.getRow(1).getCell(columnas.length).address };
  hoja.getRow(1).height = 32;
  agregarListas(libro, hoja, tipo, opciones);

  columnas.forEach((campo, posicion) => {
    const columna = hoja.getColumn(posicion + 1);
    columna.width = opciones[campo] ? 44 : ['direccion', 'tutorNombre', 'especialidad'].includes(campo) ? 34 : Math.max(19, Math.min(28, campo.length + 8));
    if (CAMPOS_TEXTO.has(campo)) columna.numFmt = '@';
    const celda = hoja.getRow(1).getCell(posicion + 1);
    celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14343B' } };
    celda.alignment = { vertical: 'middle', wrapText: true };
    celda.note = `${OBLIGATORIOS[tipo].includes(campo) ? 'Obligatorio' : 'Opcional'}: ${DESCRIPCIONES[tipo][campo]}`;
  });

  const guia = libro.addWorksheet('Instrucciones', { views: [{ state: 'frozen', ySplit: 6 }] });
  guia.columns = [{ width: 26 }, { width: 16 }, { width: 90 }];
  guia.addRow(['GUÍA DE CARGA MASIVA']);
  guia.addRow(['1. Completa solo la hoja ' + tipo + '; no cambies los encabezados ni su orden.']);
  guia.addRow(['2. Usa identificadores reales del sistema. No incluyas contraseñas ni fórmulas.']);
  guia.addRow(['3. No añadas filas de ejemplo. Máximo 500 registros y 5 MB por archivo.']);
  guia.addRow(['4. Sube el XLSX o CSV, revisa la previsualización y confirma para aplicar.']);
  if (tipo === 'ALUMNOS') {
    guia.addRow(['5. Correo institucional: cuenta de acceso. Correo personal: contacto opcional. Ambos son datos diferentes.']);
    guia.addRow(['6. correoProveedor es obligatorio en cada fila. Selecciona Microsoft 365 o GoDaddy. Segundo nombre es opcional.']);
  } else if (tipo === 'DOCENTES' || tipo === 'PERSONAL') {
    guia.addRow(['5. correoProveedor opcional: Microsoft 365 o GoDaddy; vacío utiliza GoDaddy.']);
  }
  if (Object.keys(opciones).length) guia.addRow(['Elige los valores en las listas desplegables. La hoja Catalogos muestra todas las opciones vigentes.']);
  const filaEncabezadoGuia = guia.addRow(['Campo técnico', 'Requerido', 'Cómo completarlo']).number;
  guia.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF14343B' } };
  guia.getRow(filaEncabezadoGuia).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  guia.getRow(filaEncabezadoGuia).height = 25;
  guia.getRow(filaEncabezadoGuia).eachCell((celda) => {
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14343B' } };
    celda.alignment = { vertical: 'middle', wrapText: true };
  });
  columnas.forEach((campo) => guia.addRow([
    campo,
    OBLIGATORIOS[tipo].includes(campo) ? 'Sí' : 'No',
    DESCRIPCIONES[tipo][campo],
  ]));
  guia.getColumn(3).alignment = { vertical: 'middle', wrapText: true };
  return libro;
}
