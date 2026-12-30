# Logos, favicon e indexado · 1.48.1

- **Logo en pantalla:** los logos claros se muestran sobre el color oscuro de marca en acceso, calendario imprimible y vistas previas. Si el logo falta o no carga, la web usa el de IUA (`/icon-192.png`), igual que la app.
- **Logo impreso:** al subir un logo claro, su copia PNG se guarda sobre el color primario. Los logos subidos antes de esta versión deben **volver a subirse** en Configuración para que se vean en los PDF. Actas y boletas en PDF y Excel ya incluyen el logo cuando está en WebP.
- **Iconos:** ambos portales publican `favicon.ico`, `apple-touch-icon.png`, `manifest.json` e iconos de 192 y 512 px, generados desde `mobile/assets/iua/icono.png`.
- **Indexado:** los dos portales y la API responden `X-Robots-Tag: noindex`. `robots.txt` permite el rastreo a propósito: con `Disallow` los buscadores no leerían esa indicación. El sitio público `iua.edu.mx` vive en otro repositorio.
- **Rutas:** los iconos usan rutas absolutas; cada portal debe publicarse en la raíz de su dominio, como hoy.

Sin migraciones. Comprobar tras el despliegue: `robots.txt` como texto, `manifest.json`, encabezado `X-Robots-Tag` y logo en el acceso.
