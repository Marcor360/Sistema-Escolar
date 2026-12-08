# Navegación web del Portal Alumno

Candidata 1.43.9. Solo el portal web sincroniza React Navigation con History API y usa `fullHistory` para conservar visitas repetidas a una pestaña; Android/iOS conservan la navegación y la restauración local existente. No hay dependencias ni migraciones nuevas.

| URL | Pantalla |
| --- | --- |
| / | Inicio |
| /login | Acceso desde la raíz sin sesión |
| /materias | Mi aula |
| /materias/tareas | Tareas |
| /calificaciones | Calificaciones |
| /finanzas | Estado de cuenta |
| /calendario | Calendario |
| /tramites | Ventanilla |
| /tramites/pendientes | Pendientes |
| /tramites/asistencias | Asistencias |
| /tramites/preferencias | Avisos |
| /tramites/sesiones | Sesiones |
| /perfil | Perfil |
| /perfil/documentos | Documentos |
| /perfil/mi-carrera | Carrera |

Un enlace directo sin sesión conserva el destino mientras se muestra el acceso. Tras verificar credenciales, rol ALUMNO, cambio obligatorio de contraseña y consentimiento, se interpreta la ruta local. No se introduce un redirect externo ni un parámetro de retorno arbitrario. Una ruta desconocida abre Inicio. En calendario y tareas solo se aceptan parámetros de contexto validados; no se admiten credenciales, matrículas ni datos de expediente en la URL.

IIS conserva el proxy de mismo origen y el fallback SPA; los recursos faltantes bajo /_expo y /assets no se convierten en HTML. Solo los bundles JS/CSS Expo con hash y respuesta exitosa reciben caché larga. Los otros recursos estáticos conservan la política anterior. La API usa private, no-store por defecto (las políticas explícitas de controladores públicos prevalecen). No se cambia la caché académica en memoria.

## Aceptación pendiente
- CI: typecheck, pruebas de Expo, build web, recorrido Playwright, controles de PowerShell y versión.
- IIS real: visitar enlaces directos, recargar y usar atrás/adelante; verificar con DevTools que HTML no se almacena de forma prolongada, bundles con hash sí y respuestas privadas no se almacenan.
- Validar sesión vencida, otra cuenta, contraseña inicial y consentimiento antes de publicar. No se cambian notificaciones, enlaces universales de tiendas ni instrumentación analítica en este PR.
