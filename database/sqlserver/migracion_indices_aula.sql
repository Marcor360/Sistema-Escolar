-- SQL Server no indexa las claves foráneas: sin estos índices cada consulta por clase, alumno o usuario recorre la tabla.
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_actividad_clase' AND object_id = OBJECT_ID('actividades'))
  CREATE INDEX idx_actividad_clase ON actividades(grupo_materia_id, activo);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_material_clase' AND object_id = OBJECT_ID('materiales'))
  CREATE INDEX idx_material_clase ON materiales(grupo_materia_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_entrega_alumno' AND object_id = OBJECT_ID('entregas'))
  CREATE INDEX idx_entrega_alumno ON entregas(alumno_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_inscripcion_grupo' AND object_id = OBJECT_ID('inscripciones'))
  CREATE INDEX idx_inscripcion_grupo ON inscripciones(grupo_id, estatus);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_clase_docente' AND object_id = OBJECT_ID('grupo_materias'))
  CREATE INDEX idx_clase_docente ON grupo_materias(docente_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_calificacion_clase' AND object_id = OBJECT_ID('calificaciones'))
  CREATE INDEX idx_calificacion_clase ON calificaciones(grupo_materia_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_participacion_clase' AND object_id = OBJECT_ID('participaciones_asignatura'))
  CREATE INDEX idx_participacion_clase ON participaciones_asignatura(grupo_materia_id, estado);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_notificacion_usuario' AND object_id = OBJECT_ID('notificaciones'))
  CREATE INDEX idx_notificacion_usuario ON notificaciones(usuario_id, created_at);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_pago_cargo' AND object_id = OBJECT_ID('pagos'))
  CREATE INDEX idx_pago_cargo ON pagos(cargo_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_orden_pago_alumno' AND object_id = OBJECT_ID('ordenes_pago'))
  CREATE INDEX idx_orden_pago_alumno ON ordenes_pago(alumno_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_orden_pago_cargo' AND object_id = OBJECT_ID('ordenes_pago'))
  CREATE INDEX idx_orden_pago_cargo ON ordenes_pago(cargo_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_tramite_alumno' AND object_id = OBJECT_ID('tramites'))
  CREATE INDEX idx_tramite_alumno ON tramites(alumno_id);

-- Declarados en migracion_indices.sql, pero ausentes en bases instaladas desde baseline_v1.
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_alumnos_plantel' AND object_id = OBJECT_ID('alumnos'))
  CREATE INDEX idx_alumnos_plantel ON alumnos(plantel_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_eventos_plantel' AND object_id = OBJECT_ID('eventos_calendario'))
  CREATE INDEX idx_eventos_plantel ON eventos_calendario(plantel_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'idx_eventos_fecha_inicio' AND object_id = OBJECT_ID('eventos_calendario'))
  CREATE INDEX idx_eventos_fecha_inicio ON eventos_calendario(fecha_inicio);
