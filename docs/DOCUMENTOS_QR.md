# Constancias y kárdex con código QR · 1.48.0

Control Escolar emite constancias de estudios y kárdex en PDF. Cada documento tiene folio y un código QR que abre una página pública para comprobarlo.

## Reglas

- **Constancia:** requiere alumno activo con inscripción regular activa en el ciclo vigente.
- **Kárdex:** incluye solo resultados definitivos con evaluación cerrada, del plan de la inscripción regular más reciente. No incluye programas especiales, parciales ni promedios propuestos.
- **Promedio:** simple, en base 10 y a dos decimales, con el último resultado de cada materia según la fecha de su ciclo. No pondera créditos.
- El contenido queda fijo al emitir. Corregir después una nota o un nombre no cambia el documento; hay que cancelarlo y emitir otro.
- Cancelar exige motivo, queda en la bitácora académica y no se revierte. El motivo no se muestra al público ni al alumno.
- El folio (`CE-000012`, `KA-000013`) es consecutivo y visible. El código del QR es aleatorio de 128 bits, así que no se deduce del folio.
- Son documentos informativos con espacio para sello y firma. No sustituyen al certificado oficial ni llevan firma electrónica.

## Verificación pública

`/verificar/:codigo` del portal web no pide sesión. Muestra folio, tipo, institución, plantel, alumno, plan, fecha y si está cancelado; en la constancia, también grupo y ciclo; en el kárdex, número de materias y promedio. No muestra matrícula, calificaciones por materia ni datos de contacto. Admite 30 consultas por minuto por dirección.

El promedio se incluye para detectar un kárdex alterado. Solo lo ve quien tiene el documento o su código.

## Acceso

ADMINISTRATIVO emite, descarga y cancela en sus planteles; SUPERADMIN, en todos. ALUMNO descarga los propios no cancelados desde Mis documentos en la app o portal. DIRECTOR consulta y descarga en sus planteles, sin emitir ni cancelar. MAESTRO y FINANZAS no reciben acceso.

Si el alumno se trasladó, emitir o descargar su kárdex exige acceso a todos los planteles que aportan calificaciones; si nadie lo tiene, lo hace SUPERADMIN.

## Publicación

1. Ejecutar `migracion_documentos_emitidos.sql` del motor correspondiente. Crea `documentos_emitidos`; no modifica datos existentes.
2. Definir `VERIFICACION_DOCUMENTOS_URL` con la dirección pública del portal web terminada en `/verificar`, por ejemplo `https://sistema.dominio.mx/verificar`. Sin ella la API inicia, pero en producción no emite ni descarga documentos.
3. Publicar la API y después la web y la app.

La dirección queda impresa en cada documento: conservarla o redirigirla si cambia el dominio.
