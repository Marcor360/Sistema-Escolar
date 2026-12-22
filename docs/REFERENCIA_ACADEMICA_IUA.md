# Referencia académica IUA

La migración `migracion_sep_iua_referencia.sql` agrega once tablas de referencia por lote SHA-256; no crea planteles operativos, usuarios, grupos, materias, cuotas o notas. El archivo institucional se carga por separado tras verificar la base aislada. Los códigos se guardan como texto y los identificadores originales se conservan. No se almacenan CURP ni llaves privadas.

## Alcance institucional

Fuente: 20401_ProgramaEstudios_v02_IUA_Actualizado.xlsx. Incluye 3 campus, 22 carreras, 22 RVOE, 957 asignaturas y 957 relaciones de programa, 987 instituciones y 67 registros de otros catálogos. Los datos incompletos y discrepancias se preservan sin activar. Texcoco añade tres propuestas (Psicología, Pedagogía, Derecho) con 156 referencias a asignaturas existentes; sus RVOE son referencias, no reconocimiento acreditado para esa sede.

## Secuencia

1. Verificar respaldo/restauración, historial y DB_SYNC=false. Aplicar mediante el runner de migraciones, no ejecutar el DDL preliminar ni schema.sql sobre una base existente. SQL Server usa la transacción del runner, no una transacción interna.
2. En una entrega posterior: API de consulta paginada para SUPERADMIN, UI administrativa, vínculo explícito a planteles y planes operativos, catálogo curricular independiente del ciclo y aprobación documentada por sede.
3. Validar publicación, reglas de inscripción y evaluación, conservación de históricos, emisión y permisos. Solo después promover datos autorizados; no deducir periodos, créditos, vigencia o autoridad de un RVOE.

## Aceptación pendiente

Aplicar en MySQL 8.4 y SQL Server 2022 aislados, verificar las once tablas, claves compuestas, referencias, escala de RVOE y rechazo de propuestas activas; comprobar que los catálogos y expedientes anteriores permanecen intactos. No se ha ejecutado CI ni UAT al abrir este PR. Si hubo una carga manual previa, conciliar el esquema con el historial antes de migrar; no adoptar ni borrar tablas automáticamente.

## Consulta administrativa (1.41.1)

Catálogos académicos → Referencia académica oficial. Solo SUPERADMIN puede consultar lotes y catálogos. La API pagina y permite búsquedas parametrizadas; programas muestran sus asignaturas, carreras y campus, y las propuestas muestran su destino sin alterar su estado pendiente. La API no permite edición, importación, publicación ni firma. No se habilita acceso de otros roles hasta implementar vínculos explícitos y filtros de plantel. Las pruebas de integración y web agregadas se deben ejecutar en CI; no se acredita ejecución en este PR.

## Publicación operativa (1.41.2)

POST `/academico/referencia-iua/publicar` solo SUPERADMIN: lote, idCarrera, plantelId, nivelId, evidencia (referencia de autorización sin datos personales), confirmado=true. Publica un plan en una transacción, con clave interna IUA-ID, materias IUA-ID-ASIGNATURA y relación curricular independiente del ciclo. La clave oficial se conserva aparte. Exige campus y nivel previamente registrados con nombre coincidente y RVOE identificado; no publica los cuatro programas sin campus ni las tres propuestas Texcoco. La aprobación documental requiere revisión humana. Créditos 0 son el valor técnico existente, no créditos oficiales; tipo queda NULL. No crea periodos, grupos, inscripciones ni cambia escalas de notas. No reusa materias o planes existentes por similitud; rechaza conflictos para conciliación manual. Los dos puntos de asignación de materia normal y vínculo con periodo verifican pertenencia cuando el plan está publicado. Pendiente verificar otros flujos, UI de publicación, filtros, evaluación, certificación y CI en ambos motores. No desplegar hasta validar.

## Integración a main (1.41.3)

Recupera las entregas #260 y #261 fusionadas en ramas intermedias; mantiene las migraciones espejo de referencia y publicación y los parches de seguridad. La importación institucional XLSX, la conciliación explícita por identificador, la interfaz de publicación y las reglas de evaluación y egreso siguen pendientes. No carga registros ni despliega servidores. Las comprobaciones de CI de los PR originales no sustituyen las de este commit ni la validación institucional.

## Carga institucional XLSX (1.41.4)

SUPERADMIN: Catálogos académicos → Referencia académica oficial → Carga institucional Excel. Descarga la plantilla de diez hojas normalizadas (instituciones, catalogos, instrucciones, notas_layout, campus, carreras, asignaturas, rvoe, programas, oferta_propuesta). No admite el diseño original SEP directamente: conviértelo al formato de la plantilla conservando claves como texto. Límite 5 MB, 25 MB expandido, 5,000 registros por hoja y 15,000 por lote. No admite fórmulas ni CURP. Previsualización sin escrituras, hasta 100 errores, token firmado por actor y hash válido 15 minutos. Confirmación reenvía el mismo archivo y revalida. Inserción transaccional en lotes de 100; una carga repetida no altera registros y comprueba conteos. Las propuestas nunca se publican. Sin cambios al importador ordinario de 500 filas. Validar CI y ambos motores, carga real y pruebas de autorización antes de desplegar.

## Conciliación y publicación (1.41.5)

SUPERADMIN selecciona un lote, consulta las ofertas originales paginadas, identifica campus/nivel oficiales y selecciona los identificadores operativos activos. La conciliación requiere evidencia y se conserva por lote; no reasigna vínculos existentes. Una publicación exige vínculo explícito de campus/nivel y evidencia separada de autorización del RVOE. No se publican las propuestas ni las carreras sin campus/clave oficial. El operador debe revisar notas de origen, incluida la fila marcada como ejemplo, antes de confirmar; no se inventan créditos ni periodos. Los niveles y planteles se crean previamente con los catálogos existentes. La UI no habilita otros roles ni móvil. Pendiente prueba de publicación con datos reales, CI de ambos motores y UAT. No desplegar aún.

## Integración curricular y evaluación (1.41.6)

La malla publicada se vincula a periodos reales mediante Materias → Contextos. Para asignar una materia a un grupo de plan IUA se exige pertenencia a malla y vínculo activo con el periodo; se conservan grupos vacíos y apertura flexible. La inscripción y reinscripción verifican las clases existentes antes de asignar y no cambian cuotas ni cupos. La captura final ordinaria y de recursamiento valida los límites oficiales del RVOE; las parciales conservan el régimen de clase. La reinscripción aplica la mínima aprobatoria oficial sin redondeo; los planes no publicados mantienen las reglas históricas. El avance curricular web se consulta desde Historial del alumno, por plan y ámbito de plantel, y distingue pendientes, no cursadas, no acreditadas, acreditadas y conciliación. Para título/certificado de un plan publicado se requiere acreditar toda la malla y conciliar el perfil SEP ya autorizado con RVOE, campus, claves y asignaturas; no se fabrican créditos, tipo, periodos, certificados ni firmas. Los documentos ya emitidos no se alteran. La validación de la carga real, pruebas de publicación y UAT de todos los flujos siguen pendientes. No despliega ni emite certificados por sí mismo.

## Mi carrera (1.42.1)

Expo nativo y portal Expo Web comparten Perfil → Mi carrera, con acceso desde Calificaciones. Consulta exclusiva por identidad del token, sin parámetros de alumno y sin almacenamiento persistente; se invalida la lectura al cambiar de sesión o salir de la pantalla. Muestra programa, plantel, nivel, plan, RVOE de referencia, avance y categorías separadas, materias paginadas y créditos documentados. No confunde evaluación publicada, resolución registrada o crédito desconocido con acreditación. Los planes sin criterio oficial no reciben porcentaje ni créditos acreditados. Los requisitos no comprobados se remiten a Control Escolar; no es una certificación. Conserva acceso a calificaciones y documentos propios; no añade funciones administrativas a Expo. Sin migraciones ni dependencias nuevas. CI y UAT físico pendientes.

## Resoluciones documentadas y certificación (1.42.2)

Control Escolar conserva folio, fecha, estudios de origen, autoridad y referencia verificable del documento oficial resguardado en el expediente; no se sube un PDF desde este formulario. Los registros históricos conservan sus campos faltantes en NULL, nunca se completan por inferencia. El mismo folio no puede cambiar datos documentales en el mismo alumno/plan. Listado paginado por plan y ámbito; exportación incluye estado pendiente de conciliación. No hay efectos académicos automáticos, ni se resuelven duplicados de notas; la representación autorizada y una futura conciliación explícita siguen pendientes. En certificado total, la configuración administrativa debe coincidir con el perfil SEP de firma autorizado; no lo reemplaza ni altera el orden o los valores que se firman. Se conservan los permisos de firma y validación XSD. Migración espejo incremental sin eliminar datos. CI y UAT pendientes.

## Distribución curricular desde Excel (1.42.3)

En Carreras y planes → Distribución curricular, descarga XLSX vinculado al ID del plan y revisión. Las dos hojas contienen datos autorizados del plan y materias con ID/clave, periodo, tipo, créditos, horas y requisitos (IDs separados por comas). No se deducen créditos, horas o periodicidad. El servidor comprueba identidad del plan, revisión, alcance, formato, claves, malla oficial completa en la previsualización y seriación; no escribe registros al validar. Aplicar al formulario sustituye su borrador local; el guardado ordinario vuelve a comprobar revisión y materias dentro de transacción. Los periodos históricos mantienen su copia. Sin dependencias nuevas ni migraciones. CI, integración y UAT pendientes.


## Integridad y preparación curricular (1.42.5)

El guardado definitivo y la previsualización comparten la obligación de incluir todas las materias de la malla publicada. No cambia los planes no publicados ni las copias históricas de periodos. Control Escolar muestra por plantel y plan las asignaturas distribuidas, faltantes, inactivas y ajenas; la bitácora incorpora las acciones de distribución, RVOE, certificación y resolución. No certifica aprobación institucional ni egreso.

### Carga por consola

Compilar el backend con sus dependencias instaladas y ejecutar desde la raíz:

```powershell
node scripts/cargar-referencia-iua.cjs "C:\ruta\plantilla_iua.xlsx"
```

Sin opciones solo valida localmente, calcula SHA-256 e imprime conteos. Usa el mismo parser de diez hojas que la API. El formato original SEP todavía requiere normalización explícita; no se deducen campos ni se publican planes. Para una previsualización remota, configurar IUA_API_URL (HTTPS /api) y un token temporal SUPERADMIN en IUA_ACCESS_TOKEN fuera de Git; añadir `--preview`. Solo después de revisar el SHA-256, entorno, respaldo y autorización institucional, usar `--confirmar SHA256` para reenviar la previsualización y confirmar el mismo archivo en la API. No registrar el token ni persistir datos personales en Git. La carga solo crea referencia, no publica planes. CI y validación con archivo real pendientes.


## Revisión documental y seguimiento propio (1.43.0)

Control Escolar permite validar u observar la evidencia de una resolución mediante otro usuario autorizado, con alcance del plantel del plan y del expediente, referencia de revisión, versión concurrente y bitácora. La revisión no autoriza equivalencias, revalidaciones, créditos, notas ni expedición: el estado académico continúa pendiente de conciliación. Los registros históricos no se completan por inferencia. Migración incremental espejo sin eliminación de datos. No se añade flujo de gestión en Expo.

Mi carrera muestra el desglose de asignaturas obligatorias/optativas y el estado documental de no adeudo, servicio social y conclusión según el expediente propio, sin detalles privados ni firma. Una evidencia registrada puede requerir revalidación; no supone que todos los requisitos sean aplicables o estén cumplidos. Las reglas de elección de optativas y los efectos académicos de resoluciones requieren programas y resoluciones autorizados; no se relaja el bloqueo de emisión existente. El historial de egreso indexa registros por clase e intento antes de proyectarlos, sin cambiar sus reglas. CI y UAT pendientes.


## Historial de revisiones (1.43.1)

Cada guardado de distribución crea una instantánea inmutable en la misma transacción que el plan y la bitácora, con revisión, fuente, duración, modalidad, periodicidad, materias, actor y fecha. La migración copia solo la revisión vigente existente; actor y fecha originales se conservan como desconocidos (NULL). No reconstruye revisiones perdidas ni altera las copias de periodos. La consulta administrativa paginada por plan requiere los permisos existentes y alcance de plantel; Expo no agrega gestión. El detalle conserva IDs, créditos, horas, tipo y seriación históricos; los nombres mostrados son referencias actuales. No hay restauración, eliminación o edición de copias. Pendientes: fijación de versión curricular por expediente de alumno, reglas oficiales de optativas y conciliación académica. CI, migración en staging y UAT pendientes.


## Revisión curricular vinculada al expediente (1.43.2)

Control Escolar puede vincular una revisión conservada por alumno y carrera, con referencia documental, actor y fecha, únicamente si existe una inscripción del plan y ambos pertenecen al plantel autorizado. La clave única impide sustituirla por otra mediante este flujo; la repetición exacta es idempotente. No hay asignación masiva ni retroactiva por inferencia. Mi carrera consulta la copia vinculada para periodos, tipo y créditos; en expedientes sin vinculación, la distribución vigente se identifica como referencia y los créditos se dejan sin confirmar. No altera calificaciones, cuotas, criterios de acreditación, malla SEP ni expedición. La fijación automática en altas futuras y los cambios autorizados entre revisiones requieren un flujo adicional de conciliación. Migración espejo sin eliminar datos; CI y UAT pendientes.


## Grupos automáticos en reinscripción (1.43.3)

Los grupos regulares creados automáticamente al completar reinscripciones o cohortes mixtas reutilizan la carga de asignaturas obligatorias del periodo ya existente en altas ordinarias. Las optativas no se asignan automáticamente y las clases quedan sin docente hasta su asignación. Se conserva la apertura flexible cuando no hay distribución, las copias de periodos, los cupos y las transacciones de cartera; no se modifican grupos previos ni se duplican cargos. Las pruebas de integración cubren reinscripción automática y ambos órdenes de completar una cohorte mixta. Sin nuevas migraciones ni dependencias.

## Ingreso ordinario y revisión curricular (1.43.4)

La primera inscripción ordinaria de un alumno sin inscripciones ni resoluciones previas puede vincular automáticamente la revisión histórica de la copia conservada del primer periodo académico. La evidencia identifica la solicitud ordinaria y el periodo; la bitácora registra al ejecutor. La vinculación se realiza dentro de la misma transacción que la inscripción y los cargos, incluso en cohortes mixtas. No se anticipa al estado pendiente de agrupación ni se modifica una vinculación existente. Si no existe copia histórica verificable, hay antecedentes o se ingresa en un periodo posterior, se mantiene la conciliación documental de Control Escolar. No supone aprobación de equivalencias ni modifica calificaciones, RVOE o certificación.

## Preparación de grupos (1.43.5)

Con una copia conservada del periodo, el indicador de preparación compara exclusivamente las materias obligatorias con las clases asignadas que tienen materia y contexto activos. Las optativas no asignadas no cuentan como faltantes obligatorios. Una obligatoria sin contexto activo sigue pendiente de conciliación. Para periodos sin copia se conserva el indicador informativo anterior de contextos activos; no se infiere obligatoriedad. No se crean clases retroactivamente, no se cambia el ciclo de vida de los grupos ni se modifica el cálculo de créditos o la selección de optativas.

## Conciliación de grupos vacíos (1.43.6)

Control Escolar puede recuperar las materias obligatorias de un grupo regular vacío en ciclo activo o en preparación desde Grupos → Administrar. El diagnóstico no escribe, identifica la copia congelada, las materias y los inscritos; la confirmación exige la misma revisión, IDs y evidencia. Rechaza grupos con materias existentes, bajas o inscripciones históricas, periodos sin copia y materias/contextos inactivos. Bloqueos y bitácora en la misma transacción; no usa el plan vigente como sustituto, no asigna optativas ni docentes, no modifica notas o cargos. Los grupos cerrados o parcialmente configurados requieren revisión individual. Sin migraciones ni dependencias adicionales. CI y aceptación pendientes.

## Seriaciones al reinscribir (1.43.7)

La cotización y la comprobación de solicitudes pendientes consultan los requisitos de las materias obligatorias de destino según la copia del periodo, o su distribución vigente cuando aún no existe copia. Contrastan la trayectoria del mismo plan, incluyendo intentos definitivos publicados. Los requisitos no acreditados o ambiguos exigen el avance condicional documentado ya existente; no se acreditan equivalencias ni se deducen seriaciones para planes que no las han capturado. Finanzas no recibe el detalle de las materias. La huella académica incorpora la revisión y resultado de las seriaciones, invalidando solicitudes pendientes si cambian los requisitos o su cumplimiento. Sin migraciones ni dependencias; no implementa la selección individual de optativas ni la transición de revisiones.

## Corrección HTTP (1.43.8)

El parser JSON específico de distribución curricular se registra mediante un middleware con nombre distinto, para que Nest no omita su parser global por detectar el nombre jsonParser en la pila. Se mantienen los límites del parser general y los 2 MiB de distribución, los DTO, guards y rate limiting. La regresión HTTP comprueba login con cuerpo válido e inválido, otra ruta JSON y límites de tamaño. Sin migraciones ni cambios de dependencias.


## Constructor curricular por periodos (1.43.10)

Carreras y planes → Distribución curricular agrupa las materias pendientes y asignadas por año, semestre o cuatrimestre. Permite buscar pendientes, seleccionarlas en bloque, reutilizar el catálogo institucional para planes no publicados y mover materias conservando créditos, horas y requisitos. Los planes publicados siguen exigiendo toda su malla oficial. No asigna créditos ni periodos por inferencia. En Grupos se distingue la primera asignación docente de la reasignación y se muestran los pendientes. Se conservan los endpoints, revisiones históricas, importación Excel y controles de plantel. Sin migraciones ni dependencias; CI y UAT pendientes. No carga las 957 referencias ni acredita su publicación en staging.

## Diagnóstico de conciliación del lote (1.43.17)

Catálogos académicos → Referencia académica oficial → selecciona el SHA-256 autorizado → Generar diagnóstico sin cambios. Solo SUPERADMIN. El informe JSON incluye los conteos del lote de IUA (institución 20401) y su diferencia respecto de los documentados, contextos por carrera, publicaciones y distribución, relaciones faltantes, claves discordantes, materias ajenas y propuestas separadas. Las coincidencias por nombre normalizado o clave entre carreras son exclusivamente candidatos para revisión humana. Ningún registro se fusiona, publica, asigna, acredita o modifica. Los conteos de referencia no certifican que el lote seleccionado sea el archivo oficial: es necesario contrastar SHA-256 y evidencia documental. El diagnóstico usa el máximo de filas por hoja del importador y rechaza informes truncados. No incluye expedientes de alumnos ni evidencias personales.

El issue #287 permanece abierto hasta obtener evidencia del lote real de staging, validar distribución, asignación docente, cupos, seriaciones y reglas de optativas con Control Escolar y completar UAT. El informe ayuda a identificar discrepancias, no sustituye esta conciliación.
