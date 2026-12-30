# Cargas masivas · 1.45.0

Todas se hacen en **Importar y promover → Importar expedientes**: descargar plantilla, completar, previsualizar y confirmar. Máximo 500 filas y 5 MB por archivo, CSV o XLSX sin fórmulas.

## Tipos

El orden de la tabla es el recomendado para una institución nueva.

| Tipo | Rol además de Superadmin | Se considera duplicado |
| --- | --- | --- |
| NIVELES | Administrativo | Plantel y clave |
| CARRERAS | Administrativo | Plantel, nivel, clave y versión del plan |
| PERIODOS | Administrativo | Carrera y ciclo, con la misma clave o el mismo número |
| MATERIAS | Administrativo | Clave |
| DOCENTES | Administrativo | Se reporta como error |
| PERSONAL | Ninguno | Se reporta como error |
| GRUPOS | Administrativo | Plantel, ciclo y nombre |
| ASIGNACIONES | Administrativo | Grupo y materia |
| ALUMNOS | Finanzas | Matrícula, CURP o correo |
| INSCRIPCIONES | Administrativo | Se reporta como error |
| CONCEPTOS | Finanzas | Clave |
| CARGOS | Finanzas | Alumno, concepto, ciclo, periodo, descripción y vencimiento |
| PAGOS | Finanzas | Cargo, método y referencia; sin referencia: cargo, método, importe y fecha |

Calificaciones, distribución del plan, calendario, movimientos bancarios y referencia IUA conservan su propia importación.

## Plantillas

- La hoja `Catalogos` contiene los registros vigentes dentro de los planteles del usuario y alimenta las listas desplegables. Hasta 2000 opciones por columna.
- La celda admite el valor solo (`12`) o la opción completa (`12 | 1A · 2027-1 · Centro`). Los archivos anteriores siguen funcionando.
- Se leen correos que Excel convierte en vínculo, texto con formato y CSV guardado en Windows-1252.

## Reglas de los tipos nuevos

- Un error en cualquier fila impide confirmar. Los duplicados se omiten sin modificar datos.
- Al confirmar se repite toda la validación dentro de una transacción; si algo cambió, no se guarda nada.
- PERIODOS vincula las materias previstas en la distribución del plan, igual que el alta individual.
- ASIGNACIONES completa el docente de una materia que no lo tiene. Nunca reemplaza a otro docente.
- CARGOS no admite colegiaturas, becas, descuentos ni recargos como concepto: tienen su propio flujo.
- PAGOS exige que la matrícula corresponda al cargo, no permite exceder el saldo ni pagar un cargo con un cobro en línea pendiente, y pide referencia en transferencias. Para corregir un pago se usa la anulación individual.
- Cada alta queda en la bitácora académica o financiera.

Sin cambios de esquema.
