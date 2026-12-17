# Permisos y desbloqueo móvil 1.43.12

El AAB 1.43.11 citado abajo es un artefacto histórico de staging; no acredita la versión 1.43.12.

La aplicación es exclusiva de ALUMNO. El alumno inicia sesión con su contraseña al menos una vez y puede activar huella o rostro en Perfil. La app no guarda la contraseña ni datos biométricos: `expo-secure-store` delega la verificación al sistema operativo. El guard biométrico se elimina al cerrar sesión o cambiar la contraseña.

Al salir de la app o tras 30 minutos sin actividad, una cuenta con biometría activa oculta la interfaz privada. Al desbloquear, la app consulta `/auth/me` y renueva el access token si hace falta. La API sigue validando identidad, rol ALUMNO, expediente activo, versión de sesión, expiración absoluta de hasta 30 días y revocación por dispositivo. Las sesiones WEB conservan el cierre de servidor a los 30 minutos. Sin biometría, el cliente móvil cierra su sesión al vencer la inactividad.

El desbloqueo biométrico es una protección local: la API no recibe una prueba criptográfica de huella o rostro. Por ello el refresh móvil sigue siendo una credencial sensible y se guarda en SecureStore. Una sesión móvil revocada, caducada o afectada por cambio de contraseña exige login de nuevo. Validar en staging la API de la candidata 1.43.12 antes de distribuir la app. La estabilización 1.43.11 no incluye el flujo de biometría.

Tras un desbloqueo válido se guarda la nueva marca de actividad local. Los avisos push móviles pueden llegar mientras la app está bloqueada, siempre que la sesión siga vigente y el alumno mantenga la preferencia activa; el contenido mostrado por el sistema operativo es genérico y no incluye datos escolares privados.

## Permisos

| Recurso | Comportamiento |
| --- | --- |
| Archivos de tareas | El alumno abre el selector de documentos del sistema cuando toca seleccionar. Solo se recibe el archivo elegido; no se solicita acceso general al almacenamiento. |
| Notificaciones | Se solicita permiso al tocar Activar avisos en Perfil. Requiere proyecto EAS, FCM/APNs y proveedor habilitado en API; sin esa configuración no hay entrega push. |
| Biometría | El alumno la activa voluntariamente en Perfil y el sistema operativo muestra su cuadro de verificación. La app no pide cámara. |
| Red | INTERNET y ACCESS_NETWORK_STATE para consumir la API HTTPS. |

`android.blockedPermissions` excluye `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` y `SYSTEM_ALERT_WINDOW` del manifiesto Android generado. Se conservan los permisos de notificaciones y biometría provistos por sus módulos nativos.

## Compilación local de staging

El 12 de diciembre de 2026 se generó `mobile/apk/Sistema-Escolar-1.43.11-vc12-preview.aab` contra la API de staging, después del ajuste de actividad local al desbloquear. Gradle terminó correctamente; el script comprobó versión 1.43.11, código 12, permisos del manifiesto, mapa R8 y firma. SHA-256: `A82609A19DEBA4EBE70A564D565C2DAD231113E1832AF707213C0F8B032DC413`. El código 12 quedó persistido en `mobile/app.json`; la siguiente compilación local propone 13. El AAB previo con código 11 queda reemplazado por este para las pruebas y ninguno se ha distribuido.

## Verificación física pendiente

1. Android con huella/rostro configurado: activar, salir de la app, volver y desbloquear. Repetir después de 30 minutos con API 1.43.12.
2. Cancelar el cuadro biométrico, quitar el enrolamiento y volver a intentar. No se deben mostrar datos privados antes del desbloqueo.
3. Revocar la sesión del dispositivo y cambiar contraseña; ambos deben exigir login nuevo. Comprobar web tras 30 minutos de inactividad.
4. Con un alumno de prueba y en staging, elegir un PDF sintético con el selector de Android. Confirmar que el archivo seleccionado se conserva al volver y que el envío funciona cuando el alumno lo confirma. Repetir cancelando el selector y comprobar que no se envía nada. Hacer ambas pruebas con biometría activa e inactiva, sin conceder acceso general al almacenamiento.
5. Con FCM/APNs configurados, aceptar y denegar avisos desde Perfil; verificar entrega real en un teléfono firmado.

Las pruebas automáticas y el AAB no sustituyen esta verificación en dispositivos físicos.
