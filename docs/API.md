# API — Sistema Escolar

Guía de referencia acumulativa; revisión del ciclo de alumnos el 2/nov/2026 para 1.35.15. Los apartados con número de PR conservan su corte. Los controladores/DTO y contratos de módulo prevalecen ante una descripción histórica; el checker contrasta las rutas reales de clientes/API, no certifica exhaustividad de este documento.

Base: `http://localhost:3000/api` · Autenticación: `Authorization: Bearer <token>` ·
Documentación interactiva: `/api/docs` (Swagger), solo fuera de producción. Los DTO anotados con validadores generan sus esquemas al compilar mediante el plugin oficial `@nestjs/swagger`. `SUPERADMIN` accede a todo.

Para el resumen por rol y las decisiones que requieren validación institucional, consulta
[MATRIZ_ACCESO.md](MATRIZ_ACCESO.md).

## Disponibilidad

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | /health | público | Comprueba conexión de base de datos: 200 o 503. |
| GET | /health/live | público | Proceso activo y versión; no comprueba base ni almacenamiento. |
| GET | /health/ready | público | Base, historial de migraciones y uploads legibles/escribibles; 200 con versión o 503 si no está lista. |

## Autenticación
| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | /auth/login | público | Devuelve `accessToken` y la sesión, o `{segundoFactorRequerido, desafio}` si la cuenta usa verificación en dos pasos |
| POST | /auth/login/verificacion | público con desafío vigente (5 min) | Completa el acceso con `{desafio, codigo}`; admite código de la aplicación o de recuperación |
| GET | /auth/segundo-factor | personal autenticado | Disponibilidad, obligación, estado y códigos restantes de la cuenta propia |
| POST | /auth/segundo-factor/iniciar | personal autenticado | Exige contraseña; devuelve la clave y el URI para la aplicación |
| POST | /auth/segundo-factor/activar | personal autenticado | Confirma el primer código, cierra las demás sesiones y muestra una vez los códigos de recuperación |
| POST | /auth/segundo-factor/codigos | personal autenticado | Sustituye los códigos de recuperación; exige un código |
| POST | /auth/segundo-factor/desactivar | personal autenticado | Retira la verificación; exige contraseña y código |
| DELETE | /usuarios/:id/segundo-factor | SUPERADMIN | Restablece la verificación de otra cuenta y cierra sus sesiones |
| POST | /auth/refresh | público con refresh válido | Rotación controlada por sesión; web usa cookie HttpOnly y móvil envía refreshToken |
| GET | /auth/me | autenticado | Perfil del usuario |
| POST | /auth/logout | autenticado | Revoca la sesión/dispositivo actual y limpia su cookie; baja/cambio de contraseña invalidan todas las sesiones por versión |
| POST | /auth/solicitar-activacion | público, 5/min por IP | Respuesta genérica; código aleatorio 256 bits por SMTP, hash persistido, reemisión invalida anteriores; las altas ALUMNO nuevas quedan pendientes |
| POST | /auth/activar-cuenta | público, 5/min por IP | Código hexadecimal de 64 caracteres y password nueva; consumo único transaccional, vigencia 1 h y revocación por session_version |
| POST | /auth/forgot-password | público | Respuesta genérica; token de un uso y 1 h, hash persistido; solicitar no acredita entrega SMTP |
| POST | /auth/reset-password | público | Cambia contraseña con el token en claro recibido por correo |
| POST | /auth/cambiar-password | autenticado | Cambio propio (exige la contraseña actual) |

Encabezado `x-portal: WEB|MOVIL` (default `WEB`): decide qué roles pueden iniciar sesión
en `/auth/login` (`WEB` → MAESTRO/ADMINISTRATIVO/FINANZAS/SUPERADMIN; `MOVIL` → ALUMNO) y
la sesión de renovación. Access de 15 minutos en ambos portales; refresh rotativo con
vencimiento máximo de 30 días. Web conserva bearer en memoria y refresh en cookie
HttpOnly/SameSite Strict/Secure en producción; móvil conserva tokens en SecureStore.
No existen JWT_EXPIRES/JWT_EXPIRES_MOVIL como parámetros de vigencia. Errores temporales
al renovar no borran la sesión; un rechazo 401/403 sí exige iniciar sesión nuevamente.
Los intentos fallidos se registran sin almacenar contraseñas ni tokens.

## Paginación
Los listados paginados responden `{ datos, total, pagina, porPagina }` (`pagina` inicia
en 1, `porPagina` por defecto 10, máximo 100). Aplica a: `GET /usuarios`, `GET /usuarios/listado`,
`GET /alumnos`, `GET /academico/grupos`, `GET /docentes`, `GET /finanzas/cargos` y
`GET /finanzas/pagos`, `GET /finanzas/adeudos` y `GET /academico/clases-seleccion`. El calendario se acota por rango de fechas. En móvil, las rutas propias `listado` se paginan; otros endpoints conservan su contrato específico. El dashboard calcula su resumen en servidor. Conciliación y envíos de cobranza también responden con páginas.

## Usuarios (SUPERADMIN)
CRUD en `/usuarios`. Regla de dominio: `ALUMNO` no se combina con roles de personal.

- GET `/usuarios` (SUPERADMIN) — paginado; parámetros `pagina` y `porPagina`.
- GET `/usuarios/listado` (ADMINISTRATIVO, FINANZAS, MAESTRO, SUPERADMIN) — paginado por tipo.
  Parámetros: `tipo` (`ALUMNO`|`DOCENTE`|`ADMINISTRATIVO`, requerido), `plantelId`,
  `buscar`, `pagina`, `porPagina`. Un `MAESTRO` sin rol de personal solo puede
  consultar `tipo=ALUMNO`, acotado a los alumnos inscritos en sus grupos.

## Planteles
| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | /planteles/mios | autenticado | Planteles asignados al usuario (`SUPERADMIN`: todos) |
| GET | /planteles | ADMINISTRATIVO, FINANZAS, MAESTRO | Listado con alcance del usuario |
| GET | /planteles/:id | ADMINISTRATIVO, FINANZAS | Detalle de un plantel dentro del alcance |
| POST | /planteles | SUPERADMIN | Alta de plantel |
| PATCH | /planteles/:id | SUPERADMIN | Edición de datos del plantel |
| PUT | /planteles/:id/director | ADMINISTRATIVO | Asigna director por correo |
| POST | /planteles/:id/personal | ADMINISTRATIVO | Asigna personal existente al plantel |
| DELETE | /planteles/:id/personal/:usuarioId | ADMINISTRATIVO | Retira la asignación |

## Alumnos
| Método | Ruta | Rol |
|---|---|---|
| GET | /alumnos?buscar=&plantelId=&pagina=&porPagina= | ADMINISTRATIVO, FINANZAS, MAESTRO |
| POST | /alumnos | FINANZAS (SUPERADMIN global) |
| PATCH | /alumnos/:id | ADMINISTRATIVO; solo datos, no estado ni plantel |
| POST | /alumnos/:id/baja · /egreso · /transferencia · /reactivacion | ADMINISTRATIVO; transiciones explícitas dentro del alcance |
| DELETE | /alumnos/:id | ADMINISTRATIVO; alias de baja, no eliminación física |
| DELETE | /alumnos/:id/permanente | SUPERADMIN; confirmación ELIMINAR y sin registros vinculados |
| GET/PATCH | /alumnos/me/perfil | ALUMNO; contacto propio, identidad inmutable |
| GET | /alumnos/me/materias · /alumnos/me/materias/listado | ALUMNO |

`GET /alumnos` está paginado (ver [Paginación](#paginación)).
La apertura integral de alumno **sin correo y cartera** es un flujo distinto,
`POST /cartera/integral/previsualizar` y `/confirmar`, reservado a Control Escolar
(ADMINISTRATIVO/SUPERADMIN). Ver [contrato](CARTERA_INTEGRAL_1.31.0.md).
La baja revoca acceso y códigos pendientes; la reactivación exige motivo no vacío,
no restaura inscripciones ni sesiones y requiere solicitar un código nuevo si
la activación o recuperación estaban pendientes. [Reglas de eliminación](ELIMINACION-REGISTROS.md).

## Docentes (ADMINISTRATIVO)
CRUD en `/docentes`. `GET /docentes?plantelId=&pagina=&porPagina=` está paginado.

## Académico
- `/academico/ciclos`, `/academico/materias`: catálogos (creación y edición: ADMINISTRATIVO; desactivación de materia: SOLO SUPERADMIN, con historial conservado).
- `/academico/grupos` (+ `/:id/materias`, `/:id/alumnos`): grupos, asignación de
  materias/docentes e inscripciones. `GET /academico/grupos?cicloId=&plantelId=&pagina=&porPagina=&inactivos=`
  está paginado; excluye grupos dados de baja (`activo=false`) salvo que se pida
  `inactivos=true`, permitido solo a ADMINISTRATIVO/SUPERADMIN. `mis-grupos` aplica la
  misma exclusión. Las consultas directas de actividades, materiales y calificaciones
  de MAESTRO también requieren que el grupo siga activo.
- `PATCH /academico/grupos/:id` (ADMINISTRATIVO): edita `nombre`, `grado`, `turno`; ciclo y plantel son inmutables. Valida alcance por plantel.
- `DELETE /academico/grupos/:id` (ADMINISTRATIVO): baja lógica (`activo=false`).
  Rechaza con 409 si el grupo tiene inscripciones con `estatus=ACTIVA`.
- `DELETE /academico/grupo-materias/:id` (ADMINISTRATIVO): quita una materia asignada
  por error (baja física). Rechaza con 409 si ya existen calificaciones, actividades o
  materiales ligados a esa asignación.
- `/academico/grupo-materias` (ADMINISTRATIVO, FINANZAS): todas las asignaciones.
- `/academico/mis-grupos` (MAESTRO): clases asignadas al docente autenticado.

## Archivos
Los archivos de `uploads/` (materiales de clase y entregas) ya no se sirven como
estáticos públicos: se descargan con un enlace firmado de 5 minutos.

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | /archivos/materiales/:id/enlace | autenticado | Valida la pertenencia y devuelve `{ url }` |
| GET | /archivos/entregas/:id/enlace | autenticado | Ídem para la entrega de un alumno |
| GET | /archivos/materiales/:id?t=&lt;token&gt; | público* | Streaming del archivo (*requiere el token firmado) |
| GET | /archivos/entregas/:id?t=&lt;token&gt; | público* | Ídem para entregas |

El cliente (web/móvil) primero pide el `/enlace` con su sesión normal, y abre la `url`
resultante con `<a>`/`Linking.openURL` — el token vuelve a validarse (firma, expiración
y pertenencia) en el propio streaming.

## Actividades y entregas
- POST `/actividades`, PATCH/DELETE `/actividades/:id` (MAESTRO dueño o ADMINISTRATIVO dentro de su alcance).
- GET `/grupo-materias/:id/actividades` · `/grupo-materias/:id/materiales`.
- POST `/actividades/:id/entrega` (ALUMNO, multipart `archivo`, límite MAX_UPLOAD_MB (5 MB por defecto), formatos permitidos).
- GET `/actividades/:id/entregas` y PATCH `/entregas/:id/calificar` (docente dueño).
- POST `/grupo-materias/:id/materiales` (multipart) para subir material de clase.

## Calificaciones
Actividades son seguimiento independiente; no calculan la nota oficial. El promedio
oficial usa P1-P3 completos; final (parcial 0) es independiente. Corregir una nota
existente exige motivo; una captura idéntica no crea historial ni modifica el registro.
Los periodos cerrados rechazan captura; control escolar puede reabrir dentro de su alcance.
GET/PATCH `/calificaciones/periodos/:grupoMateriaId/:parcial`, GET del mismo prefijo
`/historial` paginado. Cierre requiere todas las notas de inscritos vigentes.
`/calificaciones/mias` usa el ciclo vigente; `cicloId` explícito consulta historial.

- POST `/calificaciones/captura`: captura masiva `{grupoMateriaId, parcial (0=final,1..3), items[]}` con upsert.
- GET `/calificaciones/grupo-materia/:id?parcial=` · `/calificaciones/alumno/:id` · `/calificaciones/mias`.

## Calendario
GET `/calendario?desde=&hasta=&plantelId=` (ALUMNO, MAESTRO, ADMINISTRATIVO; FINANZAS solo recibe 403) · POST/DELETE (MAESTRO, ADMINISTRATIVO).
El MAESTRO recibe eventos globales y de planteles/grupos donde conserva grupos activos; sin
grupos activos solo recibe los eventos globales. No puede crear eventos en grupos inactivos ni ciclos cerrados; las altas de grupo requieren contexto configurable. Un evento de grupo no se muestra a otro grupo del mismo plantel. Los intervalos usan instantes ISO e incluyen los eventos que se solapan; máximo un año.

## Notificaciones
GET `/notificaciones/mias` (resumen compatible, máximo 100) · PATCH `/notificaciones/:id/leer` ·
GET `/notificaciones/mias/listado?pagina=1&porPagina=10&estado=NO_LEIDAS&tipo=ACADEMICA` (historial privado, para cualquier usuario autenticado).
Filtros opcionales: `estado=TODAS|NO_LEIDAS|LEIDAS`, `tipo=GENERAL|ACADEMICA|FINANCIERA`. Responde `{datos,total,pagina,porPagina,noLeidas}`; el contador `noLeidas` comprende todos los avisos propios, independientemente de los filtros. Orden descendente por fecha e ID; máximo 100 por página. Marcar como leído no cambia estados académicos o financieros.

POST `/notificaciones/difundir` (ADMINISTRATIVO; por `usuarioIds` o `rol`, limitado a destinatarios de sus planteles). Título 150 y mensaje 600 caracteres; IDs enteros positivos, máximo 500 destinatarios explícitos.

## Finanzas
| Método | Ruta | Rol | Notas |
|---|---|---|---|
| GET | /finanzas/conceptos | FINANZAS, ADMINISTRATIVO, ALUMNO | Catálogo activo |
| POST / PATCH | /finanzas/conceptos[/:id] | FINANZAS | Conceptos de cobro; beca/descuento/recargo siguen su flujo específico |
| GET/POST | /finanzas/cargos | FINANZAS, ADMINISTRATIVO (solo GET) | Filtros `alumnoId`, `estatus`, `periodo`; GET paginado |
| POST | /finanzas/cargos/generar-colegiaturas | FINANZAS | Masivo por ciclo+periodo, idempotente |
| POST | /finanzas/cargos/aplicar-recargos | FINANZAS | % a vencidos, una vez por cargo |
| GET | /finanzas/alumnos/:id/estado-cuenta | FINANZAS, ADMINISTRATIVO | Totales, pagado y saldo por cargo |
| GET | /finanzas/me/estado-cuenta | ALUMNO | Estado de cuenta propio |
| GET/POST | /finanzas/pagos | FINANZAS, ADMINISTRATIVO (solo GET) | Pago manual actualiza estatus del cargo; GET paginado |
| POST | /finanzas/ordenes | ALUMNO, FINANZAS | Crea cargo Openpay y devuelve `urlPago`; los timeouts ambiguos conservan la orden local para conciliación y los reintentos no crean un segundo cargo |
| POST | /finanzas/webhook/openpay | público* | Confirma `order_id`, monto, moneda y tipo; el procesamiento es idempotente (*Basic Auth opcional en desarrollo; requerida en producción*) |
| GET | /finanzas/adeudos | FINANZAS, ADMINISTRATIVO | Cargos con saldo, paginados |
| POST | /finanzas/avisos-cobranza | FINANZAS | Correo con plantilla + notificación in-app |
| GET | /finanzas/bitacora | FINANZAS | Bitácora financiera limitada a los planteles asignados |

`POST /finanzas/pagos` exige `claveIdempotencia` (UUID v4). Un reintento con la misma clave y los mismos datos devuelve el pago original; reutilizarla con datos distintos responde 409. El portal conserva la clave al reintentar el mismo formulario después de un error de red. La columna y su índice único se instalan con `migracion_pagos_manual_idempotencia.sql` antes de desplegar esta versión.

## Reportes
- GET `/reportes/resumen` (ADMINISTRATIVO, FINANZAS): KPIs académicos y financieros de los planteles asignados.
- GET `/reportes/boleta/:alumnoId?cicloId=&inscripcionId=`: boleta PDF propia de alumno o control escolar dentro de scope. Maestro no obtiene boleta institucional completa. Varias inscripciones del ciclo exigen seleccionar una. Nombre institucional viene de configuración de marca, compartido con los clientes.
- GET `/reportes/grupo-materias/:id/calificaciones.xlsx`: concentrado de la clase
  (parciales, final, promedio); el maestro solo descarga sus clases.
- GET `/reportes/adeudos.xlsx`: reporte de adeudos en Excel.

## Operación ampliada y errores de contrato

- Alumnos: POST `/:id/baja`, `/:id/egreso`, `/:id/transferencia`, `/:id/reactivacion`; PATCH solo datos. Altas ALUMNO/MAESTRO se realizan desde expedientes, nunca desde alta genérica de personal.
- Ciclos: POST `/academico/ciclos/:id/activar`, `/iniciar-cierre`, `/cerrar`, reservado a SUPERADMIN con `confirmado=true`; GET `/cierre` resume faltantes.
- Importaciones: POST `/importaciones/preview` multipart y `/confirmar`, plantillas por tipo; previews cifrados persistentes por actor, expiran en 15 minutos y sobreviven reinicios. Promoción `/academico/promocion/preview` y `/confirmar` conserva historial.
- Conducta: `/conducta/incidencias`, interno de maestro/control escolar; no se expone al alumno. Analítica `/analitica`, capacidades académicas y financieras independientes.
- Finanzas: POST `/finanzas/cargos/:id/cancelacion`, `/pagos/:id/anulacion` con motivo. Operaciones masivas requieren plantel, preview y confirmación. GET `/conciliacion/ordenes`, `/conciliacion/pagos`; resolución auditable `/finanzas/ordenes/:id/conciliacion` y `/finanzas/pagos/:id/aplicacion`. Cargos/pagos/órdenes conservan plantel de origen tras transferencias.
- PATCH de materia/concepto/ciclo/grupo exige al menos un campo válido. Omisión conserva valor; null se admite solo donde el dominio lo permite. Fechas DATE usan YYYY-MM-DD; importes respetan DECIMAL(12,2), sin redondear entradas de más de dos decimales. Claves duplicadas producen 409 y recursos inexistentes 404.

Swagger y los DTO/controladores son el contrato detallado por endpoint; esta guía es un resumen operativo.

## Precisiones de 1.18.4

- Enlaces de `/archivos/*/:id/enlace`: JWT de tipo FILE de cinco minutos, ligado a la sesión y versión del usuario. Logout revoca los enlaces de ese dispositivo; cambio de contraseña/estado revoca por versión. Un enlace antiguo sin sid/ver se debe regenerar. Materiales operativos requieren ciclo/grupo/plantel vigente; alumno mantiene lectura de sus entregas históricas.
- PATCH nullable: omitir conserva el dato; null elimina apellido materno, teléfono y campos opcionales del expediente, descripción de actividad y comentarios de entrega. Las respuestas de alumno/docente incluyen el nombre recién actualizado.
- Captura oficial: retirar `observaciones` con null es una corrección real y requiere motivo; guarda historial. Nota y ponderación de actividad admiten como máximo dos decimales.
- Recuperación de una orden CREADA que Openpay confirma completed aplica el pago idempotentemente y devuelve COMPLETADA. Móvil comunica el pago confirmado y recarga el estado de cuenta.
- Eventos: título con contenido después de trim e intervalo no invertido, incluso al indicar solo hasta. Configuración institucional normaliza nombres antes de validar longitud.

Contraseñas nuevas: mínimo ocho caracteres y máximo 72 bytes UTF-8 en altas, edición, cambio y recuperación. El límite cuenta bytes, no caracteres; el login de una cuenta existente mantiene compatibilidad.

El formato nuevo de hash conserva bcrypt y marca que el límite fue validado. El login rechaza entradas con bytes sobrantes para esos hashes. Hashes anteriores conservan compatibilidad para permitir renovar contraseñas; una contraseña legacy excesiva debe renovarse para retirar su truncamiento. La columna de hash existente no cambia.

## Contratos incorporados en beta.2

Las rutas siguen omitiendo /api. El código/Swagger es el contrato detallado; esta tabla resume #42–44. RolesGuard permite SUPERADMIN y cada servicio revalida el alcance.

| Método | Ruta | Acceso y comportamiento |
|---|---|---|
| GET | /health/live | Público; proceso y versión, sin certificar DB |
| GET | /health/ready | Público; DB, historial de migraciones y permisos R/W de uploads; 503 si no está listo |
| PATCH | /calendario/:id | MAESTRO/ADMINISTRATIVO, según autor/alcance; revision de 64 caracteres del registro completo; conflicto 409; valida origen/destino |
| GET | /importaciones/plantilla?tipo= | Rol según el tipo ([tabla](CARGA_MASIVA_1.45.0.md)); XLSX con instrucciones, columnas de texto y listas de los catálogos vigentes dentro del alcance |
| GET | /importaciones/calificaciones/plantilla?grupoMateriaId=&parcial= | MAESTRO/ADMINISTRATIVO; clase autorizada; 0=Final, 1–3=parciales |
| GET | /reportes/grupo-materias/:id/plantilla-calificaciones.xlsx?parcial= | Alias de la misma plantilla/importador; rechaza clase sin inscritos o más de 500 |
| POST | /importaciones/calificaciones/preview | Multipart archivo, grupoMateriaId, parcial y motivo; hasta 500 filas/5 MB; preview cifrado del actor, 15 minutos |
| POST | /importaciones/calificaciones/confirmar | previewId y confirmado=true; consume una vez, revalida permisos/periodo/ciclo/notas y confirma todo o nada |
| GET | /reportes/mis-boletas | ALUMNO; inscripciones propias por ciclo/grupo/plantel |
| GET | /reportes/mi-boleta/enlace?cicloId=&inscripcionId= | ALUMNO; devuelve URL firmada de dos minutos |
| GET | /reportes/boleta-descarga/:id?t= | Sin bearer; exige token firmado y revalida sesión/propiedad; PDF no-store |
| GET | /biblioteca?plantelId= | ADMINISTRATIVO por plantel; carpetas y archivos privados |
| POST | /biblioteca/carpetas | Crea carpeta en plantel autorizado |
| POST | /biblioteca/archivos | Multipart; PNG/JPEG/PDF, hasta 10 MB, firma/MIME y ClamAV obligatorio |
| DELETE | /biblioteca/archivos/:id | Retira referencia y programa limpieza persistente |
| GET | /archivos/biblioteca/:id/enlace | Sesión normal; servicio restringe autorización administrativa y plantel |
| GET | /archivos/biblioteca/:id?t= | Sin bearer; exige firma vigente y revalida sesión/alcance |

La plantilla de notas conserva IDs, parcial y matrícula; la columna F es calificacion. Eliminar filas sin nota antes del preview. Matrículas/teléfonos se mantienen como texto. La descripción del evento admite null para limpiarla; la UI conserva plantel/grupo al editar, aunque la API valida cambios explícitos de ámbito autorizados.

Mis documentos en Expo reutiliza boletas y materiales; no abre la biblioteca administrativa ni crea un contrato nuevo de ficha/constancia. Los índices pueden leerse en memoria hasta cinco minutos; enlaces/PDF solo online.

El alta individual y por lote de ALUMNO genera una contraseña aleatoria no entregada y deja activacionPendiente=true. El titular solicita código privado y establece contraseña desde web o Expo; la matrícula no es una credencial. Véanse [contrato y límites de activación](REQUERIMIENTO_ACTIVACION_SEGURA.md). La entrega requiere SMTP institucional operativo.

## Actividad de sesión — #47–51

POST /auth/actividad, autenticado, sin hora enviada por el cliente; límite 12 por minuto. Los clientes notifican como máximo una vez por minuto tras interacción. GET, polling y refresh no extienden la actividad. Para sesiones WEB, la API rechaza JWT/refresh y descargas firmadas sin señal vigente de los últimos 30 minutos; las sesiones WEB históricas con NULL deben iniciar de nuevo. Las sesiones MOVIL conservan expiración absoluta y revocación por dispositivo; la app bloquea el acceso local al salir o tras 30 minutos si se activó biometría, y exige verificación antes de reanudar. Sin biometría cierra localmente tras ese plazo.

Hora y umbral del servidor; escritura atómica sobre sesión/version/expiración vigente. La señal no prueba actividad humana frente a un cliente modificado. Las notificaciones push móviles solo transmiten un aviso genérico y siguen condicionadas a sesión vigente, no revocada y preferencia activa. La migración `migracion_sesiones_inactividad.sql` pertenece al contrato histórico; 1.43.12 no añade esquema y requiere desplegar la API antes de la app. [Contrato histórico](SESIONES_INACTIVIDAD_PLAN.md) y [flujo móvil actual](../mobile/docs/PERMISOS_BIOMETRIA_1.43.12.md).


### Alta docente por invitación

El alta individual de docente no recibe contraseña inicial: solicita una invitación después de confirmar la transacción. Requiere `cedulaProfesional` o `cedulaPendiente: true`. La plantilla de importación docente también admite `cedulaPendiente` con texto `true` o `false`; cuando es `true` guarda la cédula como NULL. Las columnas de contraseña no están permitidas en archivos. La importación conserva su contrato de recuperación de acceso por correo.

### Resoluciones de conciliación

`GET /finanzas/conciliacion/resoluciones` requiere FINANZAS (o SUPERADMIN),
aplica alcance por plantel y filtra las acciones CONCILIAR_ORDEN/CONCILIAR_PAGO
antes de paginar. Usa PaginacionDto: 10 por defecto, máximo 100 y orden estable
por createdAt/id descendentes. Devuelve `{ datos, total, pagina, porPagina }`.
La ruta histórica `/finanzas/bitacora` conserva su contrato; la pantalla de
conciliación usa el nuevo listado sin descargar ni recortar 300 movimientos.

### Catálogos académicos (#97)

Ver [modelo, permisos y contrato](CATALOGOS_ACADEMICOS.md). GET/POST y GET/PATCH por
id en `/academico/catalogos/niveles`, `/carreras`, `/periodos`; escritura
ADMINISTRATIVO/SUPERADMIN por plantel y consulta adicional FINANZAS/MAESTRO en su
alcance. Paginación 10/100. Grupo acepta contexto completo opcional y filtros por
nivel/carrera/periodo académico, sin reclasificar históricos.

### Programas especiales

Administración con alcance de plantel: `GET/POST /programas-especiales`, `GET/PATCH /programas-especiales/:id` (nombre), `POST /:id/cerrar` y `/:id/cancelar` (confirmado=true y motivo). `GET/POST /:id/grupos` crea grupos manuales con cupoManual, materiaId y docenteId obligatorios; contexto académico opcional completo. `GET/PATCH /programas-especiales/grupos/:id` consulta o cambia cupo; `/asignaturas` permite GET/POST y `PATCH /asignaturas/:claseId` reasigna docente. `GET/POST /grupos/:id/inscripciones` consulta/inscribe alumnos existentes; `POST /inscripciones/:inscripcionId/baja` requiere confirmación y motivo. Los listados admiten pagina/porPagina (10 por defecto). `GET /programas-especiales/me` está reservado al alumno autenticado y solo devuelve lo propio. Ver [operación y migración](PROGRAMAS_ESPECIALES.md).

### Apertura ordinaria y agrupación

Solo SUPERADMIN/ADMINISTRATIVO con alcance del plantel: `GET /cartera`, `GET /cartera/:id`, `POST /cartera/previsualizar` y `POST /cartera/confirmar`. Contexto obligatorio: alumnoId, plantelId, cicloId, nivelId, carreraId, periodoAcademicoId, turno; grupoId opcional. Selección de conceptoIds, periodo YYYY-MM y fechaVencimiento dentro del ciclo. La previsualización devuelve tarifa del servidor y huella cotizacion; confirmar requiere esa huella, UUID idempotencia y confirmado=true. Los montos del cliente no alteran tarifas. La respuesta distingue PENDIENTE sin cargos de ABIERTA con grupo/cargos. Listado paginado de diez y búsqueda por matrícula/nombre. No existe una operación pública de agrupación independiente de la cartera.

### Recursamiento por clase

`POST /recursamientos` exige alumnoId, grupoMateriaId, cupoTotalManual explícito, UUID idempotencia y confirmado=true; solo Control Escolar dentro del plantel. Se conserva la inscripción principal y cada intento tiene identificador propio. `GET /recursamientos` y `GET /recursamientos/clases/:id` admiten paginación de diez; el maestro solo consulta sus clases. `GET /recursamientos/me` devuelve exclusivamente los intentos del alumno autenticado. `GET /recursamientos/:id` incluye sus notas independientes y valida propietario, docente asignado o gestión del plantel.

`POST /recursamientos/:id/calificaciones` aplica el régimen de la clase: P1–P4/Final y 0–10 en el nuevo, P1–P3/Final y 0–100 en el legado, con motivo y confirmación; lo usan Control Escolar o el docente asignado, respetando cierre del parcial. `POST /:id/baja`, `POST /:id/finalizar` y `PATCH /clases/:id/cupo` requieren motivo y confirmación de Control Escolar. El cupo total cuenta regulares y recursantes y no aplica la excepción automática 51–54. `GET /:id/acta` descarga CSV mediante cliente autenticado, sin URL pública; los materiales mantienen sus enlaces firmados y autorización por clase exacta. No se reemplazan notas originales ni se generan cargos de recursamiento.

Aplicar migraciones incrementales de agrupación ordinaria, apertura de cartera y recursamiento conforme al manifiesto, con DB_SYNC=false; no ejecutar schema.sql sobre bases existentes. Ver contratos y límites operativos en [cartera](prs/02-APERTURA-CARTERA.md), [agrupación](prs/03-AGRUPACION-TRANSACCIONAL.md) y [recursamiento](prs/04-RECURSAMIENTO-MATERIA.md).

- `GET /api/academico/materias/listado?pagina=1&porPagina=10&buscar=texto`: catálogo global activo, búsqueda literal por clave/nombre, respuesta `{datos,total,pagina,porPagina}`, máximo 100. ADMINISTRATIVO/FINANZAS/MAESTRO y SUPERADMIN. El endpoint `GET /api/academico/materias` conserva el arreglo compatible con selectores existentes; la asignación de materias a clases mantiene alcance por plantel.

## Identidad institucional — candidata 1.27.18 (#163)

| Método | Ruta (prefijo /api) | Acceso y contrato |
|---|---|---|
| GET | `/configuracion/marca` | Público; nombres, logoUrl, colores y actualizadoEn. `Cache-Control: no-store`. |
| PUT | `/configuracion/marca` | SUPERADMIN; nombres y colores, conservando el logo. |
| POST | `/configuracion/marca/logo` | SUPERADMIN; multipart `logo`, solo WebP ≤10 MiB. El portal convierte PNG/JPEG/WebP de entrada ≤20 MiB. |
| DELETE | `/configuracion/marca/logo` | SUPERADMIN; retira la referencia y programa limpieza. |

El logo se consulta fuera del prefijo API, en `/uploads/marca-logo-UUID.webp`, mediante el controlador público del módulo archivos: UUID nuevo por actualización, caché pública de un año e inmutable y `nosniff`. Logos previos PNG/JPEG/WebP mantienen lectura. Los documentos privados siguen requiriendo enlaces firmados y autorización; no habilitar estáticos de uploads ni publicar su directorio en IIS.

La API inspecciona firma RIFF/WEBP; no decodifica ni optimiza la imagen. Tras validar, renombra el temporal, verifica lectura y guarda la referencia en transacción. Los fallos conservan la referencia anterior y limpian el archivo nuevo. Tamaño excesivo devuelve 413; formato inválido, 400. IIS debe permitir al menos 11 MiB de solicitud multipart para este contrato. [Diagnóstico y UAT pendiente](LOGO_WEBP_STAGING_1.27.18.md).


## Seguimiento y asistencias · 1.27.53

Contrato detallado y límites: [Seguimiento y asistencias](SEGUIMIENTO_ASISTENCIAS_1.27.53.md).

| Ruta | Uso y permisos |
|---|---|
| GET /api/asistencias | Consulta paginada; ALUMNO propia, MAESTRO clases asignadas, ADMINISTRATIVO por plantel, SUPERADMIN global |
| GET /api/asistencias/clases y /lista | Clases/lista autorizadas; devuelve puedeCapturar y revision |
| POST /api/asistencias | Solo MAESTRO activo asignado; fecha civil, registros explícitos, motivo y revision; no bypass de SUPERADMIN para escritura |
| GET /api/asistencias/:id/historial | Personal académico autorizado; el alumno no recibe motivos internos |
| GET /api/seguimiento/pendientes | Conteos según capacidades y alcance; `plantelId` opcional validado para personal gestor. ADMINISTRATIVO/SUPERADMIN reciben además alumnos sin correo, activación pendiente y carteras en pausa |
| GET /api/seguimiento/calidad | Diagnóstico administrativo por plantel/global |
| GET, POST /api/seguimiento/tramites | Lista autorizada; alta solo ALUMNO con clave UUID. Tipos: CONSTANCIA, CORRECCION, DOCUMENTO y ELIMINACION_CUENTA (una abierta por alumno; otra responde 409) |
| GET /api/seguimiento/tramites/:id/historial | Propio o personal autorizado |
| PATCH /api/seguimiento/tramites/:id | Transición con revision y mensaje, asignación validada; alumno solo cancela SOLICITADO |
| GET, PATCH /api/seguimiento/preferencias | Preferencias de la cuenta autenticada |
| GET /api/seguimiento/sesiones y DELETE /sesiones/:id | Consulta/revocación propia sin secretos; sesión actual sale por logout |
| GET, POST /api/seguimiento/movimientos | FINANZAS/SUPERADMIN; listado/importación por plantel |
| POST /api/seguimiento/movimientos/preview y /:id/aplicar | Vista previa y aplicación individual a cargo; folio/clave persistidos |
| GET /api/seguimiento/respaldo | Solo SUPERADMIN; estado/antigüedad seguros, no ejecuta tareas |
| POST /api/calendario/ics/preview y /ics | Personal gestor del calendario, preview/importación de fechas UTC o civiles sin recurrencias |
| POST /api/calendario/:id/imagen | Sustituye imagen con revision, firma y limpieza postcommit |
| GET /api/calendario/:id/historial | Autor/acción/alcance para personal autorizado a gestionar el evento |

No se añade gestión de personal ni captura de asistencias a Expo. Migraciones incrementales espejo necesarias antes de iniciar la API nueva.


## Recorridos y comparativas · 1.27.54

- GET /api/analitica/comparativas: ciclo/plantel/desde/hasta; series y categorías agregadas por capacidades; no expone expedientes. Ver [definiciones y límites](RECORRIDOS_COMPARATIVAS_1.27.54.md).
- POST /api/seguimiento/calidad/preview y /confirmar: alumnoId, teléfono/CURP opcionales; confirmar exige revisión vinculada a valores y expediente actual, con control de plantel y bloqueo transaccional.
- GET /api/seguimiento/sesiones incorpora dispositivo informativo, sin agente bruto ni identificadores de hardware.

## Seguimiento de inscripción · 1.32.0

Usuarios admite `GET /api/usuarios/listado?tipo=ALUMNO&activacionPendiente=true&plantelId=ID` para ADMINISTRATIVO/SUPERADMIN: alumnos ACTIVO con usuario activo, correo asignado y activación pendiente. `sinCorreo=true` filtra expedientes activos pendientes de asignación. No se envían códigos al consultar. Cartera admite `estado=PAUSA|PENDIENTE|ABIERTA` en `GET /api/cartera`, junto con plantel, búsqueda y paginación. El servidor revalida el alcance. [Contrato y límites](ESTABILIZACION_1.32.0.md).

## Boletas con respuesta · 1.34.0

`GET /api/boletas/seguimiento` y `GET /api/boletas/inscripciones/:id` aplican alcance académico, por plantel o clase, y consulta propia de alumno. `POST /api/boletas/inscripciones/:id/responder` registra nombre completo y confirmación del alumno/tutor declarado, con estado ACEPTADA o REVISION y hasta 2000 caracteres. `POST /api/boletas/inscripciones/:id/comentarios` exige docente activo asignado a la materia. Ambos POST requieren versión e idempotencia; no modifican notas. DIRECTOR puede consultar/descargar la boleta completa dentro de sus planteles autorizados. [Contrato](BOLETAS_FIRMADAS_1.34.0.md).

### Boletas: atención y pendientes (1.35.0)

`GET /boletas/seguimiento` amplía sus filtros con estado=PENDIENTE_RESPUESTA, cicloId, grupoId, buscar y atencion=PENDIENTE|EN_ATENCION|RESUELTA. Incluye inscripciones con boleta publicada sin respuesta. Aceptadas/REVISION conservan la consulta de la última respuesta histórica con indicador vigente. `GET /boletas/filtros?tipo=plantel|ciclo|grupo` devuelve metadatos paginados y autorizados; `GET /boletas/mis-pendientes` es exclusivo del alumno propietario. `POST /boletas/inscripciones/:id/atencion` requiere rol de gestión académico, responsable elegible, respuesta/version actual, comentario de 1–2000 y UUID. Requiere En atención antes de resolver. No edita notas ni la aceptación familiar. `GET /boletas/inscripciones/:id/constancias/:respuestaId/pdf` descarga un evento ACEPTADA para familia o gestores con alcance; el maestro no accede al comprobante completo. La app también obtiene enlace firmado con formato=constancia-aceptacion y respuestaId en /reportes/mi-boleta/enlace. No se envían correos ni push por estas operaciones.

## Horarios de clase · 1.47.0

| Ruta | Contrato |
|---|---|
| GET /api/horarios/mio | MAESTRO sus clases, ALUMNO sus grupos y recursamientos activos; solo ciclo vigente |
| GET /api/horarios?grupoId=ID | ADMINISTRATIVO por plantel y SUPERADMIN global |
| POST /api/horarios y PUT /api/horarios/:id | grupoMateriaId, diaSemana 1–7 (lunes a domingo), inicio y fin HH:MM, salonId opcional; 409 si hay choque de grupo, docente o salón |
| DELETE /api/horarios/:id | Quita la sesión semanal; no afecta la clase ni sus registros |
| GET /api/horarios/salones?plantelId=ID | Salones del plantel, activos e inactivos |
| POST /api/horarios/salones y PATCH /api/horarios/salones/:id | nombre único por plantel, capacidad opcional; activo solo en PATCH |

[Reglas y límites](HORARIOS.md).

- GET `/academico/referencia-iua/diagnostico?lote=SHA256` (SUPERADMIN): informe de conciliación de solo lectura del lote IUA, conteos, referencias, contexto, malla/distribución, candidatos y propuestas. No publica ni modifica datos.

## Constancias y kárdex con QR · 1.48.0

| Ruta | Contrato |
|---|---|
| GET /api/documentos?alumnoId=ID | ADMINISTRATIVO por plantel y SUPERADMIN; folio, tipo, emisión y cancelación |
| POST /api/documentos | alumnoId y tipo CONSTANCIA o KARDEX; 409 si no cumple los requisitos |
| GET /api/documentos/:id/pdf | PDF para personal con alcance |
| POST /api/documentos/:id/cancelar | motivo de 5 a 300 caracteres; 409 si ya estaba cancelado |
| GET /api/documentos/mios | ALUMNO, solo los propios |
| GET /api/documentos/:id/enlace y /:id/descarga?t= | Enlace firmado de 5 minutos para el ALUMNO titular; no abre cancelados |
| GET /api/documentos/verificar/:codigo | Pública, 30 por minuto; 404 si no existe |

[Reglas y publicación](DOCUMENTOS_QR.md).
