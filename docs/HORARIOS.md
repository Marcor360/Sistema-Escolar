# Horarios de clase · 1.47.0

Control Escolar programa la semana de cada grupo. Docentes y alumnos consultan solo su propio horario.

## Reglas

- Una sesión pertenece a una clase (grupo y materia) y tiene día, inicio, fin y salón opcional. Una clase admite varias sesiones por semana.
- El horario es semanal y se repite durante todo el ciclo; no maneja fechas sueltas, festivos ni vigencias.
- Dentro del mismo ciclo no se puede ocupar dos veces al mismo grupo, docente o salón en horas que se traslapan. Terminar a las 08:00 y empezar a las 08:00 sí es válido.
- El choque responde 409 e indica el recurso ocupado, la clase, el día y la hora. No existe opción para forzarlo.
- También se revisan choques al cambiar el docente de una clase que ya tiene horario, en grupos regulares y especiales.
- El salón debe pertenecer al plantel del grupo y estar activo. No se desactiva un salón con clases programadas en ciclos en preparación o activos.
- Los grupos inactivos y los ciclos cerrados conservan su horario sin cambios.
- No se comparan horarios entre ciclos distintos, aunque sus fechas coincidan.

Las capturas de un mismo ciclo se procesan una por una: la fila del ciclo se bloquea al iniciar la transacción, así dos personas no pueden ocupar a la vez el mismo espacio.

## Acceso

| Función | ADMINISTRATIVO | SUPERADMIN | MAESTRO | ALUMNO |
|---|---|---|---|---|
| Programar clases y salones | Sus planteles | Todos | No | No |
| Consultar horario de un grupo | Sus planteles | Todos | No | No |
| Consultar horario propio | No | No | Sus clases | Sus grupos y recursamientos activos |

DIRECTOR consulta los horarios y salones de sus planteles sin modificarlos. FINANZAS no tiene acceso. El horario propio solo incluye el ciclo vigente.

## Dónde se usa

- Web: Inicio y seguimiento > Horarios. El selector muestra grupos regulares activos; los horarios de grupos especiales solo se capturan por la API.
- App y portal del alumno: Calendario > Mi horario.

## Publicación

Ejecutar `migracion_horarios_clase.sql` del motor correspondiente antes de iniciar la API nueva. Crea `salones` y `horarios_clase`; no modifica tablas ni datos existentes. Publicar la API antes que la web y la app.
