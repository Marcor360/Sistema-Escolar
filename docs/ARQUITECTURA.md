# Arquitectura

## Vista general

```
 App móvil (Expo) ─┐
 Portal web (Vite) ─┼── HTTPS/JSON ──> API NestJS ──> MySQL 8  ó  SQL Server 2019+
 Openpay (webhook) ─┘                     │
                                          ├─> /uploads (archivos de tareas y materiales)
                                          └─> SMTP (correos de cobranza / recuperación)
```

## Decisiones clave

**Motor de BD conmutable.** El contrato menciona SQL Server y el cliente pidió
también MySQL. Son motores distintos, así que las entidades TypeORM usan solo
tipos portables y `DB_TYPE` (mysql|mssql) selecciona el driver sin tocar código.
`database/` incluye ambos esquemas SQL equivalentes (snake_case vía
`SnakeNamingStrategy`, en `backend/src/database/`).

**Sesiones.** Access de 15 minutos y refresh rotativo con hash persistido, revocable por dispositivo. Cookie HttpOnly/SameSite Strict en web y SecureStore en móvil; bearer web en memoria. Cambio inicial obligatorio para altas y revocación global por versión en baja, contraseña o roles. Aplicar migración espejo de sesiones y actualizar API/clientes juntos.

**Autorización.** JWT (passport-jwt), validación del usuario activo y roles vigentes en base por solicitud, más guard de roles declarativo
(`@Roles('FINANZAS')`). `SUPERADMIN` tiene acceso total. Reglas de dominio:
ALUMNO es excluyente con roles de personal; el maestro solo opera sobre los
grupo-materia que tiene asignados (validación de propiedad en servicios).

**Modelo académico.** `grupo_materias` es el eje: une grupo+materia+docente y
de él cuelgan actividades, materiales y calificaciones. Las calificaciones
tienen unicidad (alumno, grupo_materia, parcial) con parcial 0 = final, lo que
permite captura masiva con upsert. En el régimen histórico, el promedio oficial usa P1–P3 y Final es independiente. La candidata 1.28.0 usa P1–P4/0–10, propuesta al 25 % por parcial y Final definitiva solo tras aprobarla o capturarla expresamente; conserva el régimen y los valores originales del historial. Las actividades no calculan esa nota. Véase [REGLAS_PILOTO.md](REGLAS_PILOTO.md).

**Finanzas (SOLID/SRP).** El dominio financiero está dividido en servicios de
responsabilidad única, cada uno sustituible sin tocar a los demás:
`ConceptosService` (catálogo), `CargosService` (cuentas por cobrar: cargos,
colegiaturas masivas en lote, recargos, saldos, adeudos, estado de cuenta),
`PagosService` (pagos de ventanilla y de pasarela), `OrdenesService` (órdenes en
línea + webhook), `CobranzaService` (avisos con plantilla) y
`BitacoraFinancieraService`. `FinanzasController` conserva las rutas y solo
orquesta. Los saldos se calculan con una consulta agrupada (`SUM` por cargo),
sin N+1. Estatus derivado de pagos confirmados: PENDIENTE → PARCIAL → PAGADO;
VENCIDO al aplicar recargos. Colegiaturas idempotentes por (alumno, concepto,
periodo).

**Pasarela.** `OpenpayService` crea cargos con redirección (checkout alojado por
Openpay: el sistema nunca toca datos de tarjeta). El webhook
`/finanzas/webhook/openpay` procesa `charge.succeeded/failed/cancelled` y
`transaction.expired`, registra el pago, recalcula el cargo y notifica al alumno.
Cada orden admite un único pago por índice único en la base y los reintentos no
duplican pago ni notificación. El pago, el recálculo del cargo y la bitácora se
confirman en una transacción. Si falla la creación externa, la orden local queda
`FALLIDA`; ante un timeout se debe conciliar `ORD-{id}` en Openpay antes de reintentar,
porque el proveedor podría haber creado el cargo aunque la respuesta no llegara.
Sin credenciales el servicio queda deshabilitado de forma segura (503 explicativo).

**Archivos.** Materiales y entregas usan Multer, UPLOADS_DIR privado, nombres UUID, límite configurable (5 MB por defecto), extensiones y firmas; limpieza persistente después del commit. La biblioteca administrativa es un módulo distinto: archivos de hasta 10 MB, PNG/JPEG/PDF, ClamAV obligatorio, cuota por plantel y cuarentena. La política del scanner/cuota de biblioteca no se extiende automáticamente a materiales/entregas. No existe almacenamiento ilimitado ni uploads estático público.

**Seguridad.** Contraseñas con bcrypt; validación con class-validator
(`whitelist: true`); `helmet` para encabezados; rate limiting global de
120 req/min y estricto de 5 req/min en login/recuperación (@nestjs/throttler);
CORS restringible con `CORS_ORIGINS`; webhook de Openpay protegido con Basic
Auth obligatoria en producción (`OPENPAY_WEBHOOK_USER/PASS`); Swagger deshabilitado con
`NODE_ENV=production`, que además exige un `JWT_SECRET` real; interceptor
global de bitácora para escrituras autenticadas; separación de ambientes por
`.env`.

**Frontend web.** React Router con carga diferida por página (code splitting) y
rutas agrupadas bajo `RutaProtegida` por rol (la API revalida en servidor).
Componentes y utilidades compartidas en `components/` y `utils/` (encabezado,
campana de notificaciones, formatos de moneda y fecha, hook `useDatos` con
carga/error/reintento); calificación en línea en la tabla de entregas; boleta
PDF descargable desde la lista de alumnos; tablas con desplazamiento horizontal
y formularios apilados en pantallas chicas. Comunicación completa: calendario
académico con interfaz, difusión de avisos por rol, recuperación de contraseña
desde el login y cambio de contraseña en Mi cuenta; la app del alumno abre en
una pestaña Inicio con resumen (tareas por entregar, saldo), avisos y próximos
eventos.

## Convención de zona horaria

Los servidores de aplicación y base de datos se configuran en `America/Mexico_City`.
Las fechas civiles de operación (vencimientos, colegiaturas y recargos) se calculan
con esa zona y se almacenan como `DATE`; los instantes se almacenan como fecha-hora.
Los clientes presentan fechas con locale `es-MX`. No se debe usar el día UTC obtenido
con `toISOString()` para decidir vencimientos, porque puede corresponder al día anterior
en México.

## Modelo de datos (resumen)

- Seguridad: roles, usuarios, usuario_roles, password_reset_tokens
- Personas: alumnos, docentes (1:1 con usuarios)
- Académico: ciclos_escolares, materias, grupos, grupo_materias, inscripciones
- Trabajo: actividades, entregas, materiales, calificaciones, eventos_calendario
- Finanzas: conceptos_pago, cargos, ordenes_pago, pagos, plantillas_correo
- Transversal: notificaciones, bitacora_financiera, bitacora_actividad

## Ampliación operativa 1.15.0

Los ciclos separan preparación de vigencia y cierre formal. Las operaciones de calificación bloquean primero el ciclo y después la clase para coordinarse con el cierre. Promoción e importaciones confirman lotes bajo transacción; los previews son cifrados y persistidos en la base, ligados al actor y con caducidad de 15 minutos; sobreviven reinicios y su consumo es único. Las instancias comparten base y secreto; rotarlo invalida previews pendientes. Los uploads requieren almacenamiento compartido si hay varias instancias.

Conducta es un módulo exclusivamente interno; no se importa en móvil y no genera notificaciones. Analítica reutiliza el promedio backend y devuelve indicadores agregados con scope por rol, sin expedientes ni notas internas.

Push usa Expo Push Service desde backend; dispositivos ligados a sesiones y cola persistida en ambos motores. Solo se contacta al proveedor cuando `PUSH_ENABLED=true`. El móvil obtiene permiso y ExpoPushToken con el ID público EAS; el access token del proveedor permanece en backend. Se verifica sesión y dueño justo antes de enviar, y se consultan recibos con límite temporal. Los avisos son genéricos.

La cola `archivos_limpieza` se escribe en la misma transacción que elimina/reemplaza la referencia pública. El worker elimina después de commit y reintenta fallos de almacenamiento; las referencias nunca se descartan silenciosamente. Los DTO rechazados limpian temporales mediante interceptor.

## Integridad operativa 1.16.0

El scope financiero se fija en `cargos.plantel_id`, `pagos.plantel_id` y `ordenes_pago.plantel_id`; una transferencia no modifica esas columnas. Las consultas/acciones financieras y bitácoras usan el origen. El selector financiero solo entrega identificadores y nombres dentro del alcance de expedientes actuales u operaciones propias.

La analítica agrega en DB y devuelve filas por clase; no carga todas las notas/expedientes/entregas para hacer filtros anidados en Node. La regla P1-P3 y la expresión SQL están en `common/promedio-oficial.ts`. El modo histórico depende de ciclo CERRADO y nunca omite materia por desactivación posterior.

`notificaciones.push_pendiente` es un outbox: la cola y la retirada del marcador se confirman en la misma transacción. La recuperación ocurre aun con push externo deshabilitado; no contacta al proveedor hasta habilitarlo.

`cobranza_envios` registra cada destinatario, clave diaria del saldo, actor, lease, intentos y resultado. Estado ENVIANDO con lease vencido pasa a INCIERTO; no se repite automáticamente una transmisión potencialmente aceptada. SMTP no garantiza exactly-once: Message-ID estable ayuda al diagnóstico, pero una incertidumbre se resuelve con verificación del proveedor y confirmación explícita. No se guardan destinatarios/asuntos/cuerpos en logs ni se devuelve email en el seguimiento.


## Estado actual de beta.2

Calendario permite PATCH con revision completa y validación de alcance de origen/destino. Importación de notas reutiliza el servicio transaccional de captura, agrega preview cifrado, motivo/historial y rechazo de datos modificados desde el preview.

Expo mantiene cinco pestañas (Inicio, Materias, Calificaciones, Pagos y Perfil) y un stack Perfil → Mis documentos; tareas se consultan desde Materias. Consulta boletas por inscripción/ciclo y materiales por materia; verifica origen y ruta de enlaces antes de abrirlos. Caché académica y de índices solo en memoria, TTL de cinco minutos e invalidación por identidad/logout; sin escritura offline ni PDFs/URLs firmadas persistidos. SecureStore conserva secretos, no expedientes. Remontaje de navegación por alumno y cancelación de respuestas antiguas complementan la autorización de servidor.

Biblioteca añade carpetas y archivos privados, con migración aditiva espejo. El detalle está en [API](API.md), [migraciones](MIGRACIONES.md) y [estado vigente](ESTADO_IMPLEMENTACION.md). El requisito de [activación segura](REQUERIMIENTO_ACTIVACION_SEGURA.md) está pendiente; la arquitectura de invitaciones no está implementada.

## Señal de actividad autenticada — #47–51

Además del cierre local, la API conserva sesiones.ultima_actividad_en. Para sesiones WEB exige señal vigente de los últimos 30 minutos en JWT, refresh y descargas firmadas. Las sesiones MOVIL mantienen la expiración absoluta y la revocación por dispositivo; la app bloquea los datos locales y exige biometría al reanudar si el alumno la activó. El login inicializa la actividad y POST /auth/actividad registra hora del servidor; consultas de fondo no la modifican. Una lectura antigua del guard web no revoca una fila renovada concurrentemente.

Clientes web/Expo notifican interacción limitada a un pulso por minuto. Esta señal autenticada no prueba que un cliente modificado tenga una persona presente. La precisión del motor y la frecuencia del pulso delimitan el umbral respecto del reloj local. Access conserva 15 minutos y refresh máximo 30 días.

Requiere la migración aditiva sesiones_inactividad y despliegue coordinado; NULL histórico exige reautenticación web. El cambio de biometría móvil 1.43.12 no agrega esquema y requiere publicar la API antes que la app. [Contrato histórico](SESIONES_INACTIVIDAD_PLAN.md) y [nuevo flujo móvil](../mobile/docs/PERMISOS_BIOMETRIA_1.43.12.md).

## Marca pública y caché — 1.27.18 (#163)

`configuracion_marca` es la fuente de nombre, logo y colores. Web revalida al iniciar, recuperar foco/visibilidad/conexión y cada 60 segundos visible; comparte metadatos entre pestañas por `storage` y conserva la última marca válida en localStorage. Expo conserva metadatos públicos en SecureStore y revalida al volver a primer plano y cada 60 segundos activa. Esta caché pública no contiene cuentas, expedientes, PDFs ni enlaces firmados y no garantiza disponibilidad offline de la imagen.

Los metadatos se sirven con `no-store`; los logos con UUID único por cambio admiten caché inmutable de un año. Solo el controlador de logos del módulo archivos expone ese patrón público. El resto de uploads conserva autorización y firma temporal. Web optimiza a WebP y el backend valida firma/lectura antes de confirmar la referencia; no se agregan dependencias nativas de imágenes. La app instalada necesita una nueva compilación para incorporar esta lógica; icono y splash nativos siguen empaquetados. [Contrato y validación](LOGO_WEBP_STAGING_1.27.18.md).
