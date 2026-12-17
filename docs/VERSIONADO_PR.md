# Política de versiones por pull request

La versión candidata se consulta en el README y los manifiestos; las entregas anteriores se conservan en [Historial](HISTORIAL_VERSIONES.md). El estado de protección de main se comprueba en GitHub, no se deduce de esta política.

## Numeración

Cada PR que vaya a integrarse incrementa la versión respecto de **su rama base**: 1.26.2 → 1.26.3 → 1.26.4 para entregas pequeñas; una ampliación grande, coordinada y validada, cambia a 1.27.0. No volver a utilizar un identificador ya fusionado, aunque el código no haya sido desplegado. Los PR simultáneos no reservan versiones: si otro PR se fusiona primero, rebasar, renumerar y volver a validar. Los PR apilados se integran en orden.

Cada entrega deberá actualizar **backend, web y mobile** en sus `package.json`, los tres `package-lock.json`, `mobile/app.json`, `docs/BETA_ACEPTACION.json`, `docs/UAT_MATRIZ_2026-10-15.json` y la versión candidata en `README.md`, con una descripción específica de alcance. No reescribir versiones de evidencias históricas.

En título/cuerpo del PR, especificar versión, propósito, archivos/módulos, validaciones ejecutadas, impacto de base de datos, migraciones, riesgos, alcance por rol y limitaciones de despliegue. Un merge no cambia IIS, el Windows Server ni una app móvil instalada.

## Preparar la versión coordinada

Desde la raíz, ejecutar `node scripts/sync-release-version.cjs 1.42.4 "Descripción de la entrega."` con una versión superior a la actual. El comando actualiza los diez archivos exigidos sin instalar dependencias ni publicar; reinicia la aceptación de la candidata y conserva confirmaciones históricas. Revisar `git diff` y ejecutar CI antes de integrar. Android `versionCode` e iOS `buildNumber` identifican compilaciones distribuidas, no PR. Verificar el último código utilizado en la tienda; EAS producción conserva su incremento automático y el APK local exige código explícito. El AAB local usa `scripts/windows/Build-MobileAab.ps1`, que incrementa y persiste `versionCode`; al compilar en varios equipos se indica el último código de Play con `-LastPlayVersionCode`.

## Controles

`scripts/check-project-consistency.cjs` comprueba que todas las versiones del monorepo coincidan. Adicionalmente `scripts/check-pr-version.cjs` compara la versión candidata con la de la rama base en CI; exige **mayor versión semántica sin sufijos**. El backend de GitHub Actions descarga historial (`fetch-depth: 0`) para disponer de `origin/<rama-base>`. El comparador dispone de pruebas `scripts/check-pr-version.test.cjs`.

Si un PR anterior sigue abierto al entrar en vigor el control, debe actualizarse a una versión superior a la que esté en su rama base. La comprobación relativa no reemplaza la revisión humana del tipo de incremento.

## Historial

La historia de versiones y PR se consulta en Git y GitHub. Los resúmenes retirados conservan [enlaces al contenido original](HISTORIAL.md). La versión de código, el número de PR, el SHA y la versión de servidor son identificadores distintos. Un merge no acredita despliegue.


## Versión visible y avisos de actualización

El administrativo y Perfil del alumno muestran la versión compilada desde su manifiesto, sin confundirla con la versión activa de API. El portal web del alumno muestra su propia versión. La API expone `GET /api/health/versiones` sin caché, con versión de API y versiones móviles publicadas por plataforma. Operación configura `IUA_ANDROID_VERSION_PUBLICADA` e `IUA_IOS_VERSION_PUBLICADA` únicamente después de comprobar que la actualización está disponible en la tienda de esa plataforma. Vacío o inválido no genera aviso; se compara numéricamente y no bloquea sesiones. No equivale a publicación, actualización OTA ni notificación push. No habilitar un valor solo porque se integró un PR.
