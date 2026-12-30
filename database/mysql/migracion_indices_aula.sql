-- Consultas por clase, alumno y usuario. MySQL ya indexa cada clave foránea; los nombres coinciden con SQL Server.
CREATE INDEX idx_actividad_clase ON actividades(grupo_materia_id, activo);
CREATE INDEX idx_material_clase ON materiales(grupo_materia_id);
CREATE INDEX idx_entrega_alumno ON entregas(alumno_id);
CREATE INDEX idx_inscripcion_grupo ON inscripciones(grupo_id, estatus);
CREATE INDEX idx_clase_docente ON grupo_materias(docente_id);
CREATE INDEX idx_calificacion_clase ON calificaciones(grupo_materia_id);
CREATE INDEX idx_participacion_clase ON participaciones_asignatura(grupo_materia_id, estado);
CREATE INDEX idx_notificacion_usuario ON notificaciones(usuario_id, created_at);
CREATE INDEX idx_pago_cargo ON pagos(cargo_id);
CREATE INDEX idx_orden_pago_alumno ON ordenes_pago(alumno_id);
CREATE INDEX idx_orden_pago_cargo ON ordenes_pago(cargo_id);
CREATE INDEX idx_tramite_alumno ON tramites(alumno_id);
