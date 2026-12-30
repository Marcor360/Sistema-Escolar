# Guía para agentes

- No recrear bases existentes, no ejecutar `schema.sql` completo, no usar `DROP`/`TRUNCATE` y no activar `DB_SYNC=true` fuera de prototipos.
- Todo cambio de esquema requiere entidad TypeORM, migración incremental en `database/mysql/` y espejo en `database/sqlserver/`; `schema.sql` es solo paridad documental.
- Validar alcance por plantel en servidor con `ScopeService`; la UI solo refleja opciones.
- Dentro de `transaction(...)`, pasar el `manager` a todo servicio que consulte la base: pedir otra conexión al pool puede bloquear la API.
- Roles: `SUPERADMIN` global; `ADMINISTRATIVO`/`FINANZAS` por planteles asignados; `DIRECTOR` consulta sus planteles sin modificar; `MAESTRO` por sus grupos; `ALUMNO` solo lo propio.
- Los archivos de `uploads/` solo se sirven mediante el módulo `archivos` con enlaces firmados de corta vida; nunca reactivar `useStaticAssets`.
- Verificación: `cd backend && npm run lint && npm run typecheck && npm test`; `cd web && npm run lint && npm run build`; `cd mobile && npx tsc --noEmit`.

La zona horaria está documentada en `docs/ARQUITECTURA.md`; las sesiones usan acceso de 15 minutos y refresh rotativo de 30 días como máximo, persistido con hash y revocable por dispositivo.

La identidad visual se configura en `configuracion_marca` y los clientes la consumen de `GET /api/configuracion/marca`.

## Versionado coordinado

- Cada PR incrementa una versión compartida mediante `node scripts/sync-release-version.cjs X.Y.Z "Alcance de la entrega"`; revisar cambios y ejecutar CI. No editar versiones individuales ni reutilizar códigos de compilación de tiendas.

## Skills locales y auditorías

- Para explorar módulos usar `$iua-arquitectura-contexto`; para seguridad, UX, recorridos y revisión previa al PR usar las skills de `.agents/skills/` descritas en `docs/AGENTES_Y_SKILLS.md`.
- Toda auditoría es solo lectura hasta que una tarea autorice cambios. Prohibido usar datos reales o emitir correos, cobros, migraciones o despliegues en auditorías automáticas.
- `.github/workflows/auditoria-agentes.yml` comprueba estructura/contratos y ejecuta smoke web simulado semanal; no es una auditoría continua por IA ni certificación UAT.
