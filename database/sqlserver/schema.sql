-- =====================================================================
-- Sistema Escolar Multiplataforma (MVP) — Esquema SQL Server 2019+
-- Equivalente 1:1 con database/mysql/schema.sql.
-- Nota: updated_at lo administra la aplicación (TypeORM @UpdateDateColumn).
-- =====================================================================
IF DB_ID('escolar') IS NULL CREATE DATABASE escolar;
GO
USE escolar;
GO

-- ---------- Seguridad / usuarios ----------
CREATE TABLE roles (
  id INT IDENTITY(1,1) PRIMARY KEY,
  clave NVARCHAR(30) NOT NULL UNIQUE,          -- ALUMNO | MAESTRO | ADMINISTRATIVO | FINANZAS | SUPERADMIN
  nombre NVARCHAR(80) NOT NULL
);

CREATE TABLE usuarios (
  id INT IDENTITY(1,1) PRIMARY KEY,
  email NVARCHAR(120) NULL,
  password_hash NVARCHAR(100) NOT NULL,
  nombre NVARCHAR(80) NOT NULL,
  segundo_nombre NVARCHAR(80) NULL,
  apellido_paterno NVARCHAR(80) NOT NULL,
  apellido_materno NVARCHAR(80) NULL,
  telefono NVARCHAR(20) NULL,
  activo BIT NOT NULL DEFAULT 1,
  session_version INT NOT NULL DEFAULT 0,
  activacion_pendiente BIT NOT NULL DEFAULT 0,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  updated_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  deleted_at DATETIME2 NULL,
  legacy_id BIGINT NULL                            -- ver migracion_legacy_id.sql (índice único filtrado)
);
CREATE UNIQUE INDEX uq_usuarios_legacy ON usuarios(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE planteles (
  id INT IDENTITY(1,1) PRIMARY KEY,
  clave NVARCHAR(80) NOT NULL UNIQUE,
  nombre NVARCHAR(150) NOT NULL,
  direccion NVARCHAR(200) NULL,
  municipio NVARCHAR(80) NULL,
  telefono NVARCHAR(20) NULL,
  director_usuario_id INT NULL,
  activo BIT NOT NULL DEFAULT 1,
  legacy_id BIGINT NULL,                           -- ver migracion_legacy_id.sql (índice único filtrado)
  CONSTRAINT fk_plantel_director FOREIGN KEY (director_usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX uq_planteles_legacy ON planteles(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE usuario_planteles (
  usuario_id INT NOT NULL,
  plantel_id INT NOT NULL,
  activo BIT NOT NULL DEFAULT 1,
  PRIMARY KEY (usuario_id, plantel_id),
  CONSTRAINT fk_up_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_up_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id) ON DELETE CASCADE
);

CREATE TABLE usuario_roles (
  usuario_id INT NOT NULL,
  rol_id INT NOT NULL,
  PRIMARY KEY (usuario_id, rol_id),
  CONSTRAINT fk_ur_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_rol FOREIGN KEY (rol_id) REFERENCES roles(id) ON DELETE CASCADE
);

CREATE TABLE password_reset_tokens (
  id INT IDENTITY(1,1) PRIMARY KEY,
  usuario_id INT NOT NULL,
  token NVARCHAR(64) NOT NULL UNIQUE,
  expira_en DATETIME2 NOT NULL,
  usado BIT NOT NULL DEFAULT 0,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  CONSTRAINT fk_prt_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE activacion_tokens (
  id NVARCHAR(36) NOT NULL PRIMARY KEY,
  usuario_id INT NOT NULL,
  token NVARCHAR(64) NOT NULL UNIQUE,
  expira_en DATETIME2 NOT NULL,
  usado BIT NOT NULL DEFAULT 0,
  intentos INT NOT NULL DEFAULT 0,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  CONSTRAINT fk_activacion_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);
CREATE INDEX idx_activacion_usuario ON activacion_tokens(usuario_id);

-- ---------- Personas ----------
CREATE TABLE alumnos (
  id INT IDENTITY(1,1) PRIMARY KEY,
  usuario_id INT NOT NULL UNIQUE,
  plantel_id INT NOT NULL,
  matricula NVARCHAR(20) NOT NULL UNIQUE,
  curp NVARCHAR(18) NULL,
  fecha_nacimiento DATE NULL,
  tutor_nombre NVARCHAR(120) NULL,
  tutor_telefono NVARCHAR(20) NULL,
  direccion NVARCHAR(200) NULL,
  estatus NVARCHAR(20) NOT NULL DEFAULT 'ACTIVO',   -- ACTIVO | BAJA | EGRESADO
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  updated_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  deleted_at DATETIME2 NULL,
  legacy_id BIGINT NULL,                           -- ver migracion_legacy_id.sql (índice único filtrado)
  CONSTRAINT fk_al_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  CONSTRAINT fk_al_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id)
);
CREATE UNIQUE INDEX uq_alumnos_legacy ON alumnos(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE docentes (
  id INT IDENTITY(1,1) PRIMARY KEY,
  usuario_id INT NOT NULL UNIQUE,
  num_empleado NVARCHAR(20) NOT NULL UNIQUE,
  cedula_profesional NVARCHAR(20) NULL,
  especialidad NVARCHAR(120) NULL,
  estatus NVARCHAR(20) NOT NULL DEFAULT 'ACTIVO',   -- ACTIVO | BAJA
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  updated_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  deleted_at DATETIME2 NULL,
  legacy_id BIGINT NULL,                           -- ver migracion_legacy_id.sql (índice único filtrado)
  CONSTRAINT fk_do_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE UNIQUE INDEX uq_docentes_legacy ON docentes(legacy_id) WHERE legacy_id IS NOT NULL;

-- ---------- Estructura académica ----------
CREATE TABLE ciclos_escolares (
  id INT IDENTITY(1,1) PRIMARY KEY,
  clave NVARCHAR(20) NOT NULL UNIQUE,
  nombre NVARCHAR(80) NOT NULL,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  activo BIT NOT NULL DEFAULT 0,
  legacy_id BIGINT NULL                            -- ver migracion_legacy_id.sql (índice único filtrado)
);
CREATE UNIQUE INDEX uq_ciclos_escolares_legacy ON ciclos_escolares(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE materias (
  id INT IDENTITY(1,1) PRIMARY KEY,
  clave NVARCHAR(20) NOT NULL UNIQUE,
  nombre NVARCHAR(120) NOT NULL,
  descripcion NVARCHAR(300) NULL,
  creditos INT NOT NULL DEFAULT 0,
  activo BIT NOT NULL DEFAULT 1,
  legacy_id BIGINT NULL                            -- ver migracion_legacy_id.sql (índice único filtrado)
);
CREATE UNIQUE INDEX uq_materias_legacy ON materias(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE grupos (
  id INT IDENTITY(1,1) PRIMARY KEY,
  ciclo_id INT NOT NULL,
  plantel_id INT NOT NULL,
  nombre NVARCHAR(40) NOT NULL,
  grado NVARCHAR(20) NULL,
  turno NVARCHAR(10) NULL,                          -- MATUTINO | VESPERTINO
  activo BIT NOT NULL DEFAULT 1,                     -- ver migracion_grupos_ciclo_vida.sql
  legacy_id BIGINT NULL,                            -- ver migracion_legacy_id.sql (índice único filtrado)
  CONSTRAINT uq_grupo_ciclo_plantel_nombre UNIQUE (ciclo_id, plantel_id, nombre),
  CONSTRAINT fk_gr_ciclo FOREIGN KEY (ciclo_id) REFERENCES ciclos_escolares(id),
  CONSTRAINT fk_gr_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id)
);
CREATE UNIQUE INDEX uq_grupos_legacy ON grupos(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE grupo_materias (
  regimen_evaluacion NVARCHAR(30) NOT NULL DEFAULT 'CUATRO_PARCIALES_10',
  id INT IDENTITY(1,1) PRIMARY KEY,
  grupo_id INT NOT NULL,
  materia_id INT NOT NULL,
  docente_id INT NULL,
  legacy_id BIGINT NULL,                            -- ver migracion_legacy_id.sql (índice único filtrado)
  CONSTRAINT uq_gm UNIQUE (grupo_id, materia_id),
  CONSTRAINT fk_gm_grupo FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE CASCADE,
  CONSTRAINT fk_gm_materia FOREIGN KEY (materia_id) REFERENCES materias(id),
  CONSTRAINT fk_gm_docente FOREIGN KEY (docente_id) REFERENCES docentes(id)
);
CREATE UNIQUE INDEX uq_grupo_materias_legacy ON grupo_materias(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE inscripciones (
  id INT IDENTITY(1,1) PRIMARY KEY,
  alumno_id INT NOT NULL,
  grupo_id INT NOT NULL,
  fecha_inscripcion DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  estatus NVARCHAR(15) NOT NULL DEFAULT 'ACTIVA',   -- ACTIVA | BAJA
  legacy_id BIGINT NULL,                            -- ver migracion_legacy_id.sql (índice único filtrado)
  CONSTRAINT uq_insc UNIQUE (alumno_id, grupo_id),
  CONSTRAINT fk_in_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
  CONSTRAINT fk_in_grupo FOREIGN KEY (grupo_id) REFERENCES grupos(id)
);
CREATE UNIQUE INDEX uq_inscripciones_legacy ON inscripciones(legacy_id) WHERE legacy_id IS NOT NULL;

-- ---------- Trabajo académico ----------
CREATE TABLE actividades (
  id INT IDENTITY(1,1) PRIMARY KEY,
  grupo_materia_id INT NOT NULL,
  titulo NVARCHAR(150) NOT NULL,
  descripcion NVARCHAR(MAX) NULL,
  tipo NVARCHAR(20) NOT NULL DEFAULT 'TAREA',       -- TAREA | EXAMEN | PROYECTO | PARTICIPACION
  parcial INT NOT NULL DEFAULT 1,
  ponderacion DECIMAL(5,2) NOT NULL DEFAULT 0,
  fecha_entrega DATETIME2 NULL,
  activo BIT NOT NULL DEFAULT 1,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  CONSTRAINT fk_ac_gm FOREIGN KEY (grupo_materia_id) REFERENCES grupo_materias(id) ON DELETE CASCADE
);

CREATE TABLE entregas (
  id INT IDENTITY(1,1) PRIMARY KEY,
  actividad_id INT NOT NULL,
  alumno_id INT NOT NULL,
  comentario_alumno NVARCHAR(500) NULL,
  archivo_nombre NVARCHAR(200) NULL,
  archivo_ruta NVARCHAR(300) NULL,
  escala_maxima INT NOT NULL DEFAULT 100,
  calificacion DECIMAL(9,6) NULL,
  comentario_docente NVARCHAR(500) NULL,
  estatus NVARCHAR(15) NOT NULL DEFAULT 'ENTREGADA', -- ENTREGADA | CALIFICADA | TARDE
  fecha_entregado DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  CONSTRAINT uq_entrega UNIQUE (actividad_id, alumno_id),
  CONSTRAINT fk_en_actividad FOREIGN KEY (actividad_id) REFERENCES actividades(id) ON DELETE CASCADE,
  CONSTRAINT fk_en_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id)
);

CREATE TABLE materiales (
  id INT IDENTITY(1,1) PRIMARY KEY,
  grupo_materia_id INT NOT NULL,
  titulo NVARCHAR(150) NOT NULL,
  archivo_nombre NVARCHAR(200) NOT NULL,
  archivo_ruta NVARCHAR(300) NOT NULL,
  mime NVARCHAR(100) NULL,
  tamano_kb INT NOT NULL DEFAULT 0,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  CONSTRAINT fk_ma_gm FOREIGN KEY (grupo_materia_id) REFERENCES grupo_materias(id) ON DELETE CASCADE
);

CREATE TABLE calificaciones (
  id INT IDENTITY(1,1) PRIMARY KEY,
  alumno_id INT NOT NULL,
  grupo_materia_id INT NOT NULL,
  parcial INT NOT NULL,                              -- 1..3, 0 = final
  escala_maxima INT NOT NULL DEFAULT 100,
  calificacion DECIMAL(11,8) NOT NULL,
  observaciones NVARCHAR(300) NULL,
  capturada_por_id INT NULL,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  updated_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  CONSTRAINT uq_calif UNIQUE (alumno_id, grupo_materia_id, parcial),
  CONSTRAINT fk_ca_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
  CONSTRAINT fk_ca_gm FOREIGN KEY (grupo_materia_id) REFERENCES grupo_materias(id) ON DELETE CASCADE,
  CONSTRAINT fk_ca_usuario FOREIGN KEY (capturada_por_id) REFERENCES usuarios(id)
);

CREATE TABLE eventos_calendario (
  ciclo_id INT NULL,
  nivel_id INT NULL,
  audiencia NVARCHAR(20) NOT NULL DEFAULT 'ACADEMICA',
  imagen_nombre NVARCHAR(100) NULL,
  id INT IDENTITY(1,1) PRIMARY KEY,
  titulo NVARCHAR(150) NOT NULL,
  descripcion NVARCHAR(400) NULL,
  tipo NVARCHAR(30) NOT NULL DEFAULT 'GENERAL',
  fecha_inicio DATETIME2 NOT NULL,
  fecha_fin DATETIME2 NULL,
  plantel_id INT NULL,
  grupo_id INT NULL,
  creado_por_id INT NULL,
  CONSTRAINT fk_ev_grupo FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE SET NULL,
  CONSTRAINT fk_ev_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id) ON DELETE SET NULL,
  CONSTRAINT fk_evento_creador FOREIGN KEY (creado_por_id) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_evento_ciclo FOREIGN KEY (ciclo_id) REFERENCES ciclos_escolares(id)
);
CREATE INDEX idx_evento_ciclo_nivel ON eventos_calendario(ciclo_id,nivel_id);

CREATE TABLE notificaciones (
    push_pendiente BIT NOT NULL DEFAULT 0,
  id INT IDENTITY(1,1) PRIMARY KEY,
  usuario_id INT NOT NULL,
  titulo NVARCHAR(150) NOT NULL,
  mensaje NVARCHAR(600) NOT NULL,
  tipo NVARCHAR(30) NOT NULL DEFAULT 'GENERAL',
  leida BIT NOT NULL DEFAULT 0,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  CONSTRAINT fk_no_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- ---------- Finanzas ----------
CREATE TABLE conceptos_pago (
  id INT IDENTITY(1,1) PRIMARY KEY,
  clave NVARCHAR(20) NOT NULL UNIQUE,
  nombre NVARCHAR(120) NOT NULL,
  tipo NVARCHAR(20) NOT NULL,                       -- INSCRIPCION | COLEGIATURA | RECARGO | DESCUENTO | BECA | OTRO
  monto_base DECIMAL(12,2) NOT NULL DEFAULT 0,
  activo BIT NOT NULL DEFAULT 1,
  legacy_id BIGINT NULL                            -- ver migracion_legacy_id.sql (índice único filtrado)
);
CREATE UNIQUE INDEX uq_conceptos_pago_legacy ON conceptos_pago(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE cargos (
    plantel_id INT NOT NULL,
  id INT IDENTITY(1,1) PRIMARY KEY,
  alumno_id INT NOT NULL,
  concepto_id INT NOT NULL,
  ciclo_id INT NULL,
  periodo CHAR(7) NULL,                             -- YYYY-MM
  clave_generacion NVARCHAR(80) NULL,
  descripcion NVARCHAR(200) NOT NULL,
  monto DECIMAL(12,2) NOT NULL,
  descuento DECIMAL(12,2) NOT NULL DEFAULT 0,
  recargo DECIMAL(12,2) NOT NULL DEFAULT 0,
  fecha_vencimiento DATE NULL,
  estatus NVARCHAR(15) NOT NULL DEFAULT 'PENDIENTE',-- PENDIENTE | PARCIAL | PAGADO | VENCIDO | CANCELADO
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  updated_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  legacy_id BIGINT NULL,                            -- ver migracion_legacy_id.sql (índice único filtrado)
  CONSTRAINT fk_cg_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
  CONSTRAINT fk_cg_concepto FOREIGN KEY (concepto_id) REFERENCES conceptos_pago(id),
  CONSTRAINT fk_cg_ciclo FOREIGN KEY (ciclo_id) REFERENCES ciclos_escolares(id)
);
CREATE INDEX idx_cargo_alumno ON cargos(alumno_id);
CREATE INDEX idx_cargo_periodo ON cargos(periodo);
CREATE UNIQUE INDEX uq_cargos_clave_generacion ON cargos(clave_generacion) WHERE clave_generacion IS NOT NULL;
CREATE INDEX idx_cargos_alumno ON cargos(alumno_id); -- ver migracion_indices.sql
CREATE UNIQUE INDEX uq_cargos_legacy ON cargos(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE ordenes_pago (
    plantel_id INT NOT NULL,
  id INT IDENTITY(1,1) PRIMARY KEY,
  alumno_id INT NOT NULL,
  cargo_id INT NULL,
  monto DECIMAL(12,2) NOT NULL,
  descripcion NVARCHAR(200) NOT NULL,
  proveedor NVARCHAR(20) NOT NULL DEFAULT 'OPENPAY',
  id_externo NVARCHAR(60) NULL,
  url_pago NVARCHAR(300) NULL,
  estatus NVARCHAR(15) NOT NULL DEFAULT 'CREADA',   -- CREADA | PENDIENTE | COMPLETADA | FALLIDA | CANCELADA | EXPIRADA
  expira_en DATETIME2 NULL,
  payload_webhook NVARCHAR(MAX) NULL,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  updated_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  CONSTRAINT fk_op_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
  CONSTRAINT fk_op_cargo FOREIGN KEY (cargo_id) REFERENCES cargos(id)
);
CREATE INDEX idx_orden_externo ON ordenes_pago(id_externo);

CREATE TABLE pagos (
    plantel_id INT NOT NULL,
  id INT IDENTITY(1,1) PRIMARY KEY,
  alumno_id INT NOT NULL,
  cargo_id INT NULL,
  orden_pago_id INT NULL,
  monto DECIMAL(12,2) NOT NULL,
  metodo NVARCHAR(15) NOT NULL,                     -- EFECTIVO | TRANSFERENCIA | TARJETA | PASARELA
  referencia NVARCHAR(60) NULL,
  clave_idempotencia NVARCHAR(36) NULL,
  estatus NVARCHAR(15) NOT NULL DEFAULT 'CONFIRMADO',
  fecha_pago DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  registrado_por_id INT NULL,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  legacy_id BIGINT NULL,                            -- ver migracion_legacy_id.sql (índice único filtrado)
  CONSTRAINT fk_pg_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
  CONSTRAINT fk_pg_cargo FOREIGN KEY (cargo_id) REFERENCES cargos(id),
  CONSTRAINT fk_pg_orden FOREIGN KEY (orden_pago_id) REFERENCES ordenes_pago(id),
  CONSTRAINT fk_pg_usuario FOREIGN KEY (registrado_por_id) REFERENCES usuarios(id)
);
CREATE INDEX idx_pago_alumno ON pagos(alumno_id);
CREATE UNIQUE INDEX uq_pagos_orden_pago ON pagos(orden_pago_id) WHERE orden_pago_id IS NOT NULL;
CREATE UNIQUE INDEX uq_pagos_clave_idempotencia ON pagos(clave_idempotencia) WHERE clave_idempotencia IS NOT NULL;
CREATE UNIQUE INDEX uq_pagos_legacy ON pagos(legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE plantillas_correo (
  id INT IDENTITY(1,1) PRIMARY KEY,
  clave NVARCHAR(30) NOT NULL UNIQUE,
  asunto NVARCHAR(150) NOT NULL,
  cuerpo_html NVARCHAR(MAX) NOT NULL
);

-- ---------- Bitácoras ----------
CREATE TABLE bitacora_financiera (
  id INT IDENTITY(1,1) PRIMARY KEY,
  plantel_id INT NULL,
  usuario_id INT NULL,
  accion NVARCHAR(60) NOT NULL,
  entidad NVARCHAR(40) NOT NULL,
  entidad_id INT NULL,
  detalle NVARCHAR(500) NULL,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE periodos_calificacion (
  id INT IDENTITY(1,1) PRIMARY KEY,
  grupo_materia_id INT NOT NULL,
  parcial INT NOT NULL,
  estatus NVARCHAR(10) NOT NULL DEFAULT 'ABIERTO',
  cerrado_por_id INT NULL,
  cerrado_at DATETIME2 NULL,
  reabierto_por_id INT NULL,
  reabierto_at DATETIME2 NULL,
  CONSTRAINT uq_periodo_calificacion UNIQUE (grupo_materia_id, parcial),
  CONSTRAINT fk_periodo_gm FOREIGN KEY (grupo_materia_id) REFERENCES grupo_materias(id) ON DELETE CASCADE
);

CREATE TABLE historial_calificaciones (
  id INT IDENTITY(1,1) PRIMARY KEY,
  calificacion_id INT NOT NULL,
  alumno_id INT NOT NULL,
  grupo_materia_id INT NOT NULL,
  parcial INT NOT NULL,
  escala_anterior INT NOT NULL DEFAULT 100,
  escala_nueva INT NOT NULL DEFAULT 100,
  detalle_calculo NVARCHAR(MAX) NULL,
  valor_anterior DECIMAL(11,8) NULL,
  valor_nuevo DECIMAL(11,8) NOT NULL,
  observacion_anterior NVARCHAR(300) NULL,
  observacion_nueva NVARCHAR(300) NULL,
  usuario_id INT NOT NULL,
  fecha DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  motivo NVARCHAR(300) NULL
);
CREATE INDEX idx_historial_calificacion ON historial_calificaciones(calificacion_id);
CREATE INDEX idx_historial_periodo ON historial_calificaciones(grupo_materia_id, parcial);
CREATE INDEX idx_bitacora_financiera_plantel ON bitacora_financiera(plantel_id, created_at DESC);

CREATE TABLE bitacora_actividad (
  id INT IDENTITY(1,1) PRIMARY KEY,
  usuario_id INT NULL,
  metodo NVARCHAR(8) NOT NULL,
  ruta NVARCHAR(200) NOT NULL,
  entidad NVARCHAR(100) NULL,
  entidad_id INT NULL,
  resultado NVARCHAR(10) NOT NULL DEFAULT N'EXITO',
  status_code SMALLINT NULL,
  ip NVARCHAR(45) NULL,
  created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

-- ---------- Configuración institucional ----------
CREATE TABLE configuracion_marca (
  id INT NOT NULL PRIMARY KEY,
  nombre_institucion NVARCHAR(150) NOT NULL CONSTRAINT df_marca_nombre DEFAULT 'Sistema Escolar',
  nombre_corto NVARCHAR(10) NOT NULL CONSTRAINT df_marca_corto DEFAULT 'SE',
  logo_url NVARCHAR(255) NULL,
  color_primario CHAR(7) NOT NULL CONSTRAINT df_marca_primario DEFAULT '#14343B',
  color_acento CHAR(7) NOT NULL CONSTRAINT df_marca_acento DEFAULT '#C79A3C',
  actualizado_en DATETIME2 NOT NULL CONSTRAINT df_marca_actualizado DEFAULT SYSUTCDATETIME()
);

INSERT INTO configuracion_marca (id) VALUES (1);
GO

-- Espejo MySQL: sesiones por dispositivo, hash de refresh rotativo.
CREATE TABLE sesiones (
  id NVARCHAR(36) NOT NULL PRIMARY KEY,
  usuario_id INT NOT NULL,
  portal NVARCHAR(5) NOT NULL,
  refresh_hash NVARCHAR(64) NOT NULL,
  version INT NOT NULL,
  expira_en DATETIME2 NOT NULL,
  ultima_actividad_en DATETIME2 NULL,
  revocada BIT NOT NULL DEFAULT 0,
  CONSTRAINT fk_sesion_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);
GO
CREATE INDEX idx_sesiones_usuario ON sesiones(usuario_id);
GO

ALTER TABLE usuarios ADD password_change_required BIT NOT NULL CONSTRAINT df_usuario_password_change DEFAULT 0;
GO

-- Ciclos explícitos, política configurable y módulos operativos. Baseline v1 intacto.
ALTER TABLE ciclos_escolares ADD estado NVARCHAR(15) NOT NULL CONSTRAINT df_ciclo_estado DEFAULT 'PREPARACION';
GO
UPDATE ciclos_escolares SET estado = CASE WHEN activo = 1 THEN 'ACTIVO' WHEN EXISTS (SELECT 1 FROM grupos g WHERE g.ciclo_id = ciclos_escolares.id) THEN 'CERRADO' ELSE 'PREPARACION' END;
ALTER TABLE conceptos_pago ADD aplica_recargo BIT NOT NULL CONSTRAINT df_concepto_recargo DEFAULT 0;
CREATE TABLE bitacora_academica (
  id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  usuario_id INT NOT NULL,
  plantel_id INT NULL,
  accion NVARCHAR(40) NOT NULL,
  entidad_id INT NOT NULL,
  detalle NVARCHAR(1000) NOT NULL,
  fecha DATETIME2 NOT NULL
);
CREATE TABLE incidencias (
  id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  alumno_id INT NOT NULL,
  grupo_id INT NOT NULL,
  registrada_por_id INT NOT NULL,
  tipo NVARCHAR(40) NOT NULL,
  gravedad NVARCHAR(10) NOT NULL,
  descripcion NVARCHAR(2000) NOT NULL,
  estado NVARCHAR(15) NOT NULL,
  fecha DATETIME2 NOT NULL
);
CREATE TABLE incidencia_seguimientos (
  id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  incidencia_id INT NOT NULL,
  usuario_id INT NOT NULL,
  nota NVARCHAR(2000) NOT NULL,
  motivo NVARCHAR(500) NOT NULL,
  estado NVARCHAR(15) NOT NULL,
  fecha DATETIME2 NOT NULL
);
CREATE TABLE push_dispositivos (
  id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  usuario_id INT NOT NULL,
  sesion_id NVARCHAR(36) NOT NULL,
  instalacion_id NVARCHAR(36) NOT NULL,
  token NVARCHAR(200) NOT NULL,
  activo BIT NOT NULL,
  actualizado_en DATETIME2 NOT NULL
);
CREATE TABLE push_envios (
  id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  notificacion_id INT NOT NULL,
  dispositivo_id INT NOT NULL,
  estado NVARCHAR(15) NOT NULL,
  intentos INT NOT NULL,
  proximo_intento DATETIME2 NOT NULL,
  ticket_id NVARCHAR(100) NULL,
  error NVARCHAR(100) NULL
);
CREATE UNIQUE INDEX uq_push_token ON push_dispositivos(token);
CREATE UNIQUE INDEX uq_push_notificacion_dispositivo ON push_envios(notificacion_id, dispositivo_id);
CREATE INDEX idx_push_pendientes ON push_envios(estado, proximo_intento);
CREATE INDEX idx_incidencia_alumno ON incidencias(alumno_id, grupo_id);
CREATE INDEX idx_seguimiento_incidencia ON incidencia_seguimientos(incidencia_id);
CREATE INDEX idx_academica_plantel ON bitacora_academica(plantel_id, fecha);

ALTER TABLE bitacora_academica ADD CONSTRAINT fk_bitacora_academica_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuarios(id);
ALTER TABLE bitacora_academica ADD CONSTRAINT fk_bitacora_academica_plantel_id FOREIGN KEY (plantel_id) REFERENCES planteles(id);
ALTER TABLE incidencias ADD CONSTRAINT fk_incidencias_alumno_id FOREIGN KEY (alumno_id) REFERENCES alumnos(id);
ALTER TABLE incidencias ADD CONSTRAINT fk_incidencias_grupo_id FOREIGN KEY (grupo_id) REFERENCES grupos(id);
ALTER TABLE incidencias ADD CONSTRAINT fk_incidencias_registrada_por_id FOREIGN KEY (registrada_por_id) REFERENCES usuarios(id);
ALTER TABLE incidencia_seguimientos ADD CONSTRAINT fk_incidencia_seguimientos_incidencia_id FOREIGN KEY (incidencia_id) REFERENCES incidencias(id);
ALTER TABLE incidencia_seguimientos ADD CONSTRAINT fk_incidencia_seguimientos_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuarios(id);
ALTER TABLE push_dispositivos ADD CONSTRAINT fk_push_dispositivos_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuarios(id);
ALTER TABLE push_dispositivos ADD CONSTRAINT fk_push_dispositivos_sesion_id FOREIGN KEY (sesion_id) REFERENCES sesiones(id) ON DELETE CASCADE;
ALTER TABLE push_envios ADD CONSTRAINT fk_push_envios_notificacion_id FOREIGN KEY (notificacion_id) REFERENCES notificaciones(id);
ALTER TABLE push_envios ADD CONSTRAINT fk_push_envios_dispositivo_id FOREIGN KEY (dispositivo_id) REFERENCES push_dispositivos(id) ON DELETE CASCADE;

CREATE TABLE archivos_limpieza (
  id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  nombre NVARCHAR(200) NOT NULL,
  intentos INT NOT NULL DEFAULT 0,
  proximo_intento DATETIME2 NOT NULL,
  error NVARCHAR(100) NULL
);
GO
CREATE UNIQUE INDEX uq_archivo_limpieza_nombre ON archivos_limpieza(nombre);

ALTER TABLE cargos ADD CONSTRAINT fk_cargos_plantel_origen FOREIGN KEY (plantel_id) REFERENCES planteles(id);
CREATE INDEX idx_cargo_plantel ON cargos(plantel_id);

ALTER TABLE pagos ADD CONSTRAINT fk_pagos_plantel_origen FOREIGN KEY (plantel_id) REFERENCES planteles(id);
CREATE INDEX idx_pago_plantel ON pagos(plantel_id);

ALTER TABLE ordenes_pago ADD CONSTRAINT fk_ordenes_pago_plantel_origen FOREIGN KEY (plantel_id) REFERENCES planteles(id);
CREATE INDEX idx_orden_pago_plantel ON ordenes_pago(plantel_id);

CREATE TABLE cobranza_envios (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 clave VARCHAR(64) NOT NULL,
 plantel_id INT NOT NULL, usuario_id INT NOT NULL, actor_id INT NOT NULL,
 saldo DECIMAL(12,2) NOT NULL,
 estado VARCHAR(15) NOT NULL DEFAULT 'PENDIENTE', intentos INT NOT NULL DEFAULT 0,
 proximo_intento DATETIME2 NOT NULL, error VARCHAR(80) NULL,
 created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
 CONSTRAINT fk_cobranza_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT fk_cobranza_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
 CONSTRAINT fk_cobranza_actor FOREIGN KEY (actor_id) REFERENCES usuarios(id)
);
CREATE UNIQUE INDEX uq_cobranza_clave ON cobranza_envios(clave);

-- 1.18.0: previews compartidos, cifrados y consumidos transaccionalmente.
CREATE TABLE importacion_previews (
 id VARCHAR(36) NOT NULL PRIMARY KEY,
 actor_id INT NOT NULL,
 tipo VARCHAR(15) NOT NULL,
 expira DATETIME NOT NULL,
 CONSTRAINT fk_importacion_preview_actor FOREIGN KEY (actor_id) REFERENCES usuarios(id)
);
GO
CREATE INDEX idx_importacion_actor_expira ON importacion_previews(actor_id,expira);
GO
CREATE TABLE importacion_filas (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 preview_id VARCHAR(36) NOT NULL,
 posicion INT NOT NULL,
 contenido VARCHAR(8000) NOT NULL,
 CONSTRAINT fk_importacion_fila_preview FOREIGN KEY (preview_id) REFERENCES importacion_previews(id) ON DELETE CASCADE
);
GO
CREATE UNIQUE INDEX uq_importacion_fila ON importacion_filas(preview_id,posicion);
GO

-- Biblioteca privada: migración aditiva, sin alterar ni recrear datos existentes.
CREATE TABLE biblioteca_carpetas (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 plantel_id INT NOT NULL,
 padre_id INT NULL,
 nombre NVARCHAR(120) NOT NULL,
 CONSTRAINT fk_biblioteca_carpeta_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT fk_biblioteca_carpeta_padre FOREIGN KEY (padre_id) REFERENCES biblioteca_carpetas(id)
);
GO
CREATE INDEX idx_biblioteca_carpeta_plantel ON biblioteca_carpetas(plantel_id,padre_id);
GO
CREATE TABLE biblioteca_archivos (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 plantel_id INT NOT NULL,
 carpeta_id INT NOT NULL,
 titulo NVARCHAR(150) NOT NULL,
 archivo_nombre NVARCHAR(200) NOT NULL,
 archivo_ruta NVARCHAR(200) NOT NULL,
 mime NVARCHAR(100) NOT NULL,
 bytes INT NOT NULL,
 categoria NVARCHAR(20) NOT NULL,
 creado_por_id INT NOT NULL,
 creado_at DATETIME NOT NULL,
 CONSTRAINT fk_biblioteca_archivo_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT fk_biblioteca_archivo_carpeta FOREIGN KEY (carpeta_id) REFERENCES biblioteca_carpetas(id),
 CONSTRAINT ck_biblioteca_bytes CHECK (bytes > 0 AND bytes <= 10485760),
 CONSTRAINT ck_biblioteca_categoria CHECK (categoria IN ('FOTO','LOGO','CALENDARIO','DOCUMENTO'))
);
GO
CREATE INDEX idx_biblioteca_archivo_plantel ON biblioteca_archivos(plantel_id,carpeta_id);
GO

-- Paridad documental de catálogos académicos (#97).
-- Aditiva: sin catálogo precargado; grupos históricos conservan contexto NULL.
CREATE TABLE niveles_academicos (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 plantel_id INT NOT NULL,
 clave NVARCHAR(20) NOT NULL,
 nombre NVARCHAR(120) NOT NULL,
 activo BIT NOT NULL DEFAULT 1,
  CONSTRAINT fk_niveles_academicos_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT uq_nivel_plantel_clave UNIQUE (plantel_id,clave)
);
GO
CREATE TABLE carreras_planes (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 plantel_id INT NOT NULL,
 clave NVARCHAR(20) NOT NULL,
 nombre NVARCHAR(120) NOT NULL,
 activo BIT NOT NULL DEFAULT 1,
 nivel_id INT NOT NULL,
 version_plan NVARCHAR(40) NOT NULL,
 CONSTRAINT fk_carrera_nivel FOREIGN KEY (nivel_id) REFERENCES niveles_academicos(id),
 CONSTRAINT fk_carreras_planes_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT uq_carrera_plan UNIQUE (plantel_id,nivel_id,clave,version_plan)
);
GO
CREATE TABLE periodos_academicos (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 plantel_id INT NOT NULL,
 clave NVARCHAR(20) NOT NULL,
 nombre NVARCHAR(120) NOT NULL,
 activo BIT NOT NULL DEFAULT 1,
 carrera_id INT NOT NULL,
 ciclo_id INT NOT NULL,
 tipo NVARCHAR(16) NOT NULL,
 numero INT NOT NULL,
  fecha_inicio DATE NULL,
  fecha_fin DATE NULL,
 CONSTRAINT fk_periodo_carrera FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id),
 CONSTRAINT fk_periodo_ciclo FOREIGN KEY (ciclo_id) REFERENCES ciclos_escolares(id),
 CONSTRAINT ck_periodo_tipo CHECK (tipo IN ('ANUAL','SEMESTRAL','CUATRIMESTRAL')),
 CONSTRAINT ck_periodo_numero CHECK (numero BETWEEN 1 AND 1000),
 CONSTRAINT fk_periodos_academicos_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT uq_periodo_carrera_ciclo_clave UNIQUE (carrera_id,ciclo_id,clave),
 CONSTRAINT uq_periodo_carrera_ciclo_numero UNIQUE (carrera_id,ciclo_id,tipo,numero)
);
GO
ALTER TABLE grupos ADD nivel_id INT NULL, carrera_id INT NULL, periodo_academico_id INT NULL;
GO
ALTER TABLE grupos ADD CONSTRAINT fk_grupos_nivel_id FOREIGN KEY (nivel_id) REFERENCES niveles_academicos(id);
GO
ALTER TABLE grupos ADD CONSTRAINT fk_grupos_carrera_id FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id);
GO
ALTER TABLE grupos ADD CONSTRAINT fk_grupos_periodo_academico_id FOREIGN KEY (periodo_academico_id) REFERENCES periodos_academicos(id);
GO
ALTER TABLE grupos ADD CONSTRAINT ck_grupo_contexto_completo CHECK ((nivel_id IS NULL AND carrera_id IS NULL AND periodo_academico_id IS NULL) OR (nivel_id IS NOT NULL AND carrera_id IS NOT NULL AND periodo_academico_id IS NOT NULL));
GO
CREATE INDEX idx_grupos_contexto ON grupos(plantel_id,nivel_id,carrera_id,periodo_academico_id);
GO

-- Paridad documental de programas especiales (#98).
-- Grupos existentes REGULAR; programas manuales sin nuevos alumnos, cargos ni cuentas.
CREATE TABLE programas_especiales (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 plantel_id INT NOT NULL,
 ciclo_id INT NOT NULL,
 clave NVARCHAR(20) NOT NULL,
 nombre NVARCHAR(120) NOT NULL,
 tipo NVARCHAR(24) NOT NULL,
 fecha_inicio DATE NOT NULL,
 fecha_fin DATE NOT NULL,
 estado NVARCHAR(16) NOT NULL DEFAULT 'ACTIVO',
 CONSTRAINT uq_programa_plantel_ciclo_clave UNIQUE (plantel_id,ciclo_id,clave),
 CONSTRAINT fk_programa_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT fk_programa_ciclo FOREIGN KEY (ciclo_id) REFERENCES ciclos_escolares(id),
 CONSTRAINT ck_programa_tipo CHECK (tipo IN ('DIPLOMADO','CERTIFICACION','ESPECIALIZACION','EXTRACURRICULAR')),
 CONSTRAINT ck_programa_estado CHECK (estado IN ('ACTIVO','CERRADO','CANCELADO')),
 CONSTRAINT ck_programa_fechas CHECK (fecha_inicio <= fecha_fin)
);
GO
ALTER TABLE grupos ADD tipo NVARCHAR(12) NOT NULL CONSTRAINT df_grupo_tipo DEFAULT 'REGULAR', programa_especial_id INT NULL, cupo_manual INT NULL;
GO
ALTER TABLE grupos ADD CONSTRAINT fk_grupo_programa FOREIGN KEY (programa_especial_id) REFERENCES programas_especiales(id);
GO
ALTER TABLE grupos ADD CONSTRAINT ck_grupo_modalidad CHECK ((tipo = 'REGULAR' AND programa_especial_id IS NULL AND cupo_manual IS NULL) OR (tipo = 'ESPECIAL' AND programa_especial_id IS NOT NULL AND cupo_manual IS NOT NULL AND cupo_manual BETWEEN 1 AND 10000));
GO
CREATE INDEX idx_grupo_programa ON grupos(programa_especial_id,tipo);
GO

-- Agrupación ordinaria incremental
CREATE TABLE solicitudes_grupo_regular (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 alumno_id INT NOT NULL REFERENCES alumnos(id),
 plantel_id INT NOT NULL REFERENCES planteles(id),
 ciclo_id INT NOT NULL REFERENCES ciclos_escolares(id),
 nivel_id INT NOT NULL REFERENCES niveles_academicos(id),
 carrera_id INT NOT NULL REFERENCES carreras_planes(id),
 periodo_academico_id INT NOT NULL REFERENCES periodos_academicos(id),
 turno NVARCHAR(10) NOT NULL,
 estado NVARCHAR(12) NOT NULL DEFAULT 'PENDIENTE',
 grupo_id INT NULL REFERENCES grupos(id),
 CONSTRAINT uq_solicitud_alumno_ciclo UNIQUE (alumno_id,ciclo_id),
 CONSTRAINT ck_solicitud_estado CHECK (estado IN ('PENDIENTE','ASIGNADA','ANULADA','PAUSA')),
 CONSTRAINT ck_solicitud_turno CHECK (turno IN ('MATUTINO','VESPERTINO')),
 CONSTRAINT ck_solicitud_asignada CHECK ((estado='ASIGNADA' AND grupo_id IS NOT NULL) OR (estado <> 'ASIGNADA' AND grupo_id IS NULL))
);
CREATE INDEX idx_solicitud_cohorte ON solicitudes_grupo_regular(plantel_id,ciclo_id,periodo_academico_id,turno,estado);

-- Apertura de cartera incremental
CREATE TABLE aperturas_cartera (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 idempotencia NVARCHAR(36) NOT NULL,
 peticion_hash NVARCHAR(64) NOT NULL,
 alumno_id INT NOT NULL,
 plantel_id INT NOT NULL,
 ciclo_id INT NOT NULL,
 solicitud_id INT NULL,
 creado_por_id INT NOT NULL,
 estado NVARCHAR(12) NOT NULL DEFAULT 'PENDIENTE',
 contexto_json NVARCHAR(MAX) NULL,
 conceptos NVARCHAR(MAX) NOT NULL,
 created_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT uq_apertura_idempotencia UNIQUE (idempotencia),
 CONSTRAINT uq_apertura_alumno_ciclo UNIQUE (alumno_id,ciclo_id),
 CONSTRAINT ck_apertura_estado CHECK (estado IN ('PENDIENTE','ABIERTA','PAUSA')),
 CONSTRAINT fk_ac_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
 CONSTRAINT fk_ac_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT fk_ac_ciclo FOREIGN KEY (ciclo_id) REFERENCES ciclos_escolares(id),
 CONSTRAINT fk_ac_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes_grupo_regular(id),
 CONSTRAINT fk_ac_usuario FOREIGN KEY (creado_por_id) REFERENCES usuarios(id)
);
CREATE UNIQUE INDEX uq_apertura_solicitud ON aperturas_cartera(solicitud_id) WHERE solicitud_id IS NOT NULL;

-- Recursamiento incremental
CREATE TABLE participaciones_asignatura (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 idempotencia NVARCHAR(36) NOT NULL,
 alumno_id INT NOT NULL,
 grupo_materia_id INT NOT NULL,
 inscripcion_principal_id INT NOT NULL,
 cupo_total_confirmado INT NOT NULL,
 intento INT NOT NULL,
 estado NVARCHAR(12) NOT NULL DEFAULT 'ACTIVA',
 activo_clave NVARCHAR(80) NULL,
 created_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT uq_participacion_idempotencia UNIQUE (idempotencia),
 CONSTRAINT uq_participacion_intento UNIQUE (alumno_id,grupo_materia_id,intento),
 CONSTRAINT fk_pa_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
 CONSTRAINT fk_pa_clase FOREIGN KEY (grupo_materia_id) REFERENCES grupo_materias(id),
 CONSTRAINT fk_pa_principal FOREIGN KEY (inscripcion_principal_id) REFERENCES inscripciones(id),
 CONSTRAINT ck_pa_intento CHECK (intento >= 1 AND cupo_total_confirmado BETWEEN 1 AND 10000),
 CONSTRAINT ck_pa_estado CHECK (estado IN ('ACTIVA','BAJA','FINALIZADA')),
 CONSTRAINT ck_pa_activa CHECK ((estado='ACTIVA' AND activo_clave IS NOT NULL) OR (estado<>'ACTIVA' AND activo_clave IS NULL))
);
CREATE TABLE cupos_recursamiento (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 grupo_materia_id INT NOT NULL,
 cupo_total_manual INT NOT NULL,
 CONSTRAINT uq_cupo_clase UNIQUE (grupo_materia_id),
 CONSTRAINT fk_cr_clase FOREIGN KEY (grupo_materia_id) REFERENCES grupo_materias(id),
 CONSTRAINT ck_cr_cupo CHECK (cupo_total_manual BETWEEN 1 AND 10000)
);
CREATE TABLE calificaciones_recursamiento (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 participacion_id INT NOT NULL,
 parcial INT NOT NULL,
 calificacion DECIMAL(5,2) NOT NULL,
 capturada_por_id INT NOT NULL,
 updated_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT uq_nota_recursamiento UNIQUE (participacion_id,parcial),
 CONSTRAINT fk_nrec_participacion FOREIGN KEY (participacion_id) REFERENCES participaciones_asignatura(id),
 CONSTRAINT fk_nrec_usuario FOREIGN KEY (capturada_por_id) REFERENCES usuarios(id),
 CONSTRAINT ck_nrec_valores CHECK (parcial BETWEEN 0 AND 3 AND calificacion BETWEEN 0 AND 100)
);
CREATE TABLE historial_recursamiento (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 participacion_id INT NOT NULL,
 parcial INT NOT NULL,
 anterior DECIMAL(9,6) NULL,
 nueva DECIMAL(9,6) NOT NULL,
 usuario_id INT NOT NULL,
 motivo NVARCHAR(400) NOT NULL,
 created_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_hrec_participacion FOREIGN KEY (participacion_id) REFERENCES participaciones_asignatura(id),
 CONSTRAINT fk_hrec_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE UNIQUE INDEX uq_participacion_activa ON participaciones_asignatura(activo_clave) WHERE activo_clave IS NOT NULL;

-- Incremental: no modifica usuarios, tokens ni sesiones existentes.
CREATE TABLE auth_correo_outbox (
 id NVARCHAR(36) NOT NULL PRIMARY KEY,
 usuario_id INT NOT NULL,
 tipo NVARCHAR(16) NOT NULL,
 estado NVARCHAR(16) NOT NULL DEFAULT 'PENDIENTE',
 version INT NOT NULL,
 clave_id VARCHAR(40) NULL,
 token_hash VARCHAR(64) NULL,
 intentos INT NOT NULL DEFAULT 0,
 proximo_intento DATETIME2 NOT NULL,
 expira_en DATETIME2 NOT NULL,
 lease_hasta DATETIME2 NULL,
 claim VARCHAR(36) NULL,
 error_codigo VARCHAR(24) NULL,
 created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
 CONSTRAINT fk_auth_outbox_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
 CONSTRAINT ck_auth_outbox_tipo CHECK (tipo IN ('ACTIVACION','RECUPERACION')),
 CONSTRAINT ck_auth_outbox_estado CHECK (estado IN ('PENDIENTE','PROCESANDO','ACEPTADO','FALLIDO','EXPIRADO','CANCELADO')),
 CONSTRAINT ck_auth_outbox_intentos CHECK (intentos >= 0 AND intentos <= 6),
 CONSTRAINT ck_auth_outbox_token CHECK ((clave_id IS NULL AND token_hash IS NULL) OR (clave_id IS NOT NULL AND token_hash IS NOT NULL))
);
CREATE INDEX idx_auth_outbox_pendiente ON auth_correo_outbox(estado,proximo_intento);
CREATE INDEX idx_auth_outbox_usuario ON auth_correo_outbox(usuario_id,tipo,expira_en);
CREATE INDEX idx_auth_outbox_expira ON auth_correo_outbox(expira_en);

-- Sin clasificar ni duplicar materias históricas.
ALTER TABLE materias ADD tipo NVARCHAR(16) NULL;
ALTER TABLE materias ADD CONSTRAINT ck_materia_tipo CHECK (tipo IS NULL OR tipo IN ('OBLIGATORIA','OPTATIVA','ADICIONAL','COMPLEMENTARIA'));
CREATE TABLE materia_contextos (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 materia_id INT NOT NULL,
 periodo_academico_id INT NOT NULL,
 activo BIT NOT NULL DEFAULT 1,
 CONSTRAINT uq_materia_periodo UNIQUE (materia_id,periodo_academico_id),
 CONSTRAINT fk_materia_contexto_materia FOREIGN KEY (materia_id) REFERENCES materias(id),
 CONSTRAINT fk_materia_contexto_periodo FOREIGN KEY (periodo_academico_id) REFERENCES periodos_academicos(id)
);

-- Temarios independientes (migracion_temarios.sql)
-- Dominio independiente: no genera actividades, inscripciones ni calificaciones.
CREATE TABLE temas (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 grupo_materia_id INT NOT NULL,
 indice INT NOT NULL,
 titulo NVARCHAR(150) NOT NULL,
 contenido NVARCHAR(MAX) NOT NULL,
 estado NVARCHAR(12) NOT NULL DEFAULT 'BORRADOR',
 desde DATETIME2 NULL,
 hasta DATETIME2 NULL,
 parcial INT NULL,
 enlace NVARCHAR(1000) NULL,
 revision INT NOT NULL DEFAULT 1,
 creador_id INT NOT NULL,
 created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
 CONSTRAINT uq_tema_clase_indice UNIQUE (grupo_materia_id, indice),
 CONSTRAINT ck_tema_estado CHECK (estado IN ('BORRADOR','PUBLICADO','CANCELADO')),
 CONSTRAINT ck_tema_numeros CHECK (indice BETWEEN 1 AND 10000 AND revision >= 1 AND (parcial IS NULL OR parcial BETWEEN 1 AND 4)),
 CONSTRAINT ck_tema_fechas CHECK (desde IS NULL OR hasta IS NULL OR hasta >= desde),
 CONSTRAINT fk_tema_clase FOREIGN KEY (grupo_materia_id) REFERENCES grupo_materias(id),
 CONSTRAINT fk_tema_creador FOREIGN KEY (creador_id) REFERENCES usuarios(id)
);
CREATE INDEX idx_tema_publicacion ON temas(grupo_materia_id, estado, desde);
CREATE TABLE tema_adjuntos (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 tema_id INT NOT NULL,
 archivo_nombre NVARCHAR(200) NOT NULL,
 archivo_ruta NVARCHAR(300) NOT NULL,
 mime NVARCHAR(100) NOT NULL,
 tamano_kb INT NOT NULL,
 activo BIT NOT NULL DEFAULT 1,
 created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
 CONSTRAINT fk_tema_adjunto FOREIGN KEY (tema_id) REFERENCES temas(id)
);
CREATE INDEX idx_tema_adjunto ON tema_adjuntos(tema_id, activo);

CREATE TABLE tema_revisiones (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 tema_id INT NOT NULL,
 revision INT NOT NULL,
 usuario_id INT NOT NULL,
 accion NVARCHAR(40) NOT NULL,
 detalle NVARCHAR(MAX) NOT NULL,
 fecha DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
 CONSTRAINT uq_tema_revision UNIQUE (tema_id,revision),
 CONSTRAINT fk_revision_tema FOREIGN KEY (tema_id) REFERENCES temas(id),
 CONSTRAINT fk_revision_tema_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

-- Aceptaciones institucionales versionadas (migracion_aceptaciones_institucionales.sql)
CREATE TABLE aceptaciones_institucionales (
  id NVARCHAR(36) NOT NULL PRIMARY KEY,
  usuario_id INT NOT NULL,
  documento NVARCHAR(32) NOT NULL,
  version_documento NVARCHAR(80) NOT NULL,
  aceptado_en DATETIME2(3) NOT NULL,
  CONSTRAINT uq_aceptacion_documento_version UNIQUE (usuario_id, documento, version_documento),
  CONSTRAINT fk_aceptacion_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- El catálogo de niveles se define después del calendario en este esquema documental.
ALTER TABLE eventos_calendario ADD CONSTRAINT fk_evento_nivel FOREIGN KEY (nivel_id) REFERENCES niveles_academicos(id);

-- Seguimiento y asistencias: migración aditiva; no modifica calificaciones ni registros previos.

CREATE TABLE asistencias (
  id INT IDENTITY(1,1) PRIMARY KEY,
  grupo_materia_id INT NOT NULL,
  alumno_id INT NOT NULL,
  plantel_id INT NOT NULL,
  fecha DATE NOT NULL,
  estado NVARCHAR(15) NOT NULL,
  capturado_por_id INT NOT NULL,
  updated_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_asistencias_grupo_materia_id FOREIGN KEY (grupo_materia_id) REFERENCES grupo_materias(id),
  CONSTRAINT fk_asistencias_alumno_id FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
  CONSTRAINT fk_asistencias_plantel_id FOREIGN KEY (plantel_id) REFERENCES planteles(id),
  CONSTRAINT fk_asistencias_capturado_por_id FOREIGN KEY (capturado_por_id) REFERENCES usuarios(id),
  CONSTRAINT uq_asistencia_clase_fecha_alumno UNIQUE (grupo_materia_id, fecha, alumno_id)
);

CREATE TABLE asistencias_historial (
  id INT IDENTITY(1,1) PRIMARY KEY,
  asistencia_id INT NOT NULL,
  usuario_id INT NOT NULL,
  anterior NVARCHAR(15) NULL,
  nuevo NVARCHAR(15) NOT NULL,
  motivo NVARCHAR(250) NOT NULL,
  created_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_asistencias_historial_asistencia_id FOREIGN KEY (asistencia_id) REFERENCES asistencias(id),
  CONSTRAINT fk_asistencias_historial_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

CREATE TABLE tramites (
  id INT IDENTITY(1,1) PRIMARY KEY,
  alumno_id INT NOT NULL,
  plantel_id INT NOT NULL,
  clave NVARCHAR(36) NOT NULL,
  tipo NVARCHAR(25) NOT NULL,
  detalle NVARCHAR(600) NOT NULL,
  estado NVARCHAR(20) NOT NULL DEFAULT 'SOLICITADO',
  responsable_id INT NULL,
  revision INT NOT NULL DEFAULT 1,
  created_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tramites_alumno_id FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
  CONSTRAINT fk_tramites_plantel_id FOREIGN KEY (plantel_id) REFERENCES planteles(id),
  CONSTRAINT fk_tramites_responsable_id FOREIGN KEY (responsable_id) REFERENCES usuarios(id),
  CONSTRAINT uq_tramite_clave UNIQUE (clave)
);

CREATE TABLE tramites_historial (
  id INT IDENTITY(1,1) PRIMARY KEY,
  tramite_id INT NOT NULL,
  usuario_id INT NOT NULL,
  estado NVARCHAR(20) NOT NULL,
  mensaje NVARCHAR(600) NOT NULL,
  created_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tramites_historial_tramite_id FOREIGN KEY (tramite_id) REFERENCES tramites(id),
  CONSTRAINT fk_tramites_historial_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

CREATE TABLE preferencias_notificacion (
  id INT IDENTITY(1,1) PRIMARY KEY,
  usuario_id INT NOT NULL,
  tipo NVARCHAR(30) NOT NULL,
  push BIT NOT NULL DEFAULT 1,
  correo BIT NOT NULL DEFAULT 1,
  CONSTRAINT fk_preferencias_notificacion_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  CONSTRAINT uq_preferencia_usuario_tipo UNIQUE (usuario_id, tipo)
);

CREATE TABLE movimientos_bancarios (
  id INT IDENTITY(1,1) PRIMARY KEY,
  huella NVARCHAR(64) NOT NULL,
  plantel_id INT NOT NULL,
  cuenta NVARCHAR(40) NOT NULL,
  folio NVARCHAR(60) NOT NULL,
  referencia NVARCHAR(60) NOT NULL,
  fecha DATE NOT NULL,
  monto DECIMAL(12,2) NOT NULL,
  clave_pago NVARCHAR(36) NOT NULL,
  cargo_id INT NULL,
  pago_id INT NULL,
  estado NVARCHAR(15) NOT NULL DEFAULT 'PENDIENTE',
  created_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_movimientos_bancarios_plantel_id FOREIGN KEY (plantel_id) REFERENCES planteles(id),
  CONSTRAINT fk_movimientos_bancarios_cargo_id FOREIGN KEY (cargo_id) REFERENCES cargos(id),
  CONSTRAINT fk_movimientos_bancarios_pago_id FOREIGN KEY (pago_id) REFERENCES pagos(id),
  CONSTRAINT uq_movimiento_huella UNIQUE (huella),
  CONSTRAINT uq_movimiento_clave_pago UNIQUE (clave_pago)
);

CREATE INDEX idx_asistencia_alumno_fecha ON asistencias(alumno_id, fecha);

CREATE INDEX idx_tramite_plantel_estado ON tramites(plantel_id, estado);
ALTER TABLE eventos_calendario ADD clave_importacion NVARCHAR(64) NULL;
GO
CREATE UNIQUE INDEX uq_evento_importacion ON eventos_calendario(clave_importacion) WHERE clave_importacion IS NOT NULL;
CREATE TABLE calendario_historial (
 id INT IDENTITY(1,1) PRIMARY KEY,
 evento_id INT NOT NULL, usuario_id INT NOT NULL, plantel_id INT NULL,
 accion NVARCHAR(20) NOT NULL, alcance NVARCHAR(600) NOT NULL,
 created_at DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE sesiones ADD dispositivo NVARCHAR(100) NOT NULL DEFAULT 'Dispositivo no identificado';

-- Aditiva: conserva entregas, adjuntos, comentarios y calificaciones existentes.
ALTER TABLE entregas ADD respuesta_texto NVARCHAR(3000) NULL;

-- Registro institucional único por alumno y CURP; no elimina ni mueve datos existentes.
-- Egresados anteriores requieren conciliación documental antes de completar este registro.
CREATE TABLE egresos_alumnos (
  id INT IDENTITY(1,1) PRIMARY KEY,
  alumno_id INT NOT NULL,
  ciclo_id INT NOT NULL,
  curp NVARCHAR(18) NOT NULL,
  fecha_egreso DATETIME2 NOT NULL,
  archivar_desde DATETIME2 NOT NULL,
  estado_archivo NVARCHAR(15) NOT NULL DEFAULT 'VIGENTE',
  ruta_archivo NVARCHAR(300) NULL,
  sha256_archivo NVARCHAR(64) NULL,
  archivado_en DATETIME2 NULL,
  CONSTRAINT fk_egresos_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
  CONSTRAINT fk_egresos_ciclo FOREIGN KEY (ciclo_id) REFERENCES ciclos_escolares(id),
  CONSTRAINT uq_egreso_alumno UNIQUE (alumno_id),
  CONSTRAINT uq_egreso_curp UNIQUE (curp)
);
CREATE INDEX idx_egreso_ciclo_fecha ON egresos_alumnos(ciclo_id, fecha_egreso);

ALTER TABLE egresos_alumnos ADD fecha_documental DATE NULL;

-- Reinscripción por periodo (1.29.0)
CREATE TABLE autorizaciones_reinscripcion (
 id INT IDENTITY(1,1) PRIMARY KEY,
 alumno_id INT NOT NULL,
 plantel_id INT NOT NULL,
 financiero_id INT NOT NULL,
 cotizacion NVARCHAR(64) NOT NULL,
 peticion_json NVARCHAR(MAX) NOT NULL,
 snapshot_json NVARCHAR(MAX) NOT NULL,
 estado NVARCHAR(12) NOT NULL DEFAULT 'AUTORIZADA',
 vence_at DATETIME2 NOT NULL,
 created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
 CONSTRAINT fk_ar_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
 CONSTRAINT fk_ar_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT fk_ar_usuario FOREIGN KEY (financiero_id) REFERENCES usuarios(id)
);
CREATE TABLE reinscripciones_periodo (
 id INT IDENTITY(1,1) PRIMARY KEY,
 idempotencia NVARCHAR(36) NOT NULL,
 peticion_hash NVARCHAR(64) NOT NULL,
 clave_origen NVARCHAR(50) NULL,
 alumno_id INT NOT NULL,
 plantel_id INT NOT NULL,
 ciclo_id INT NOT NULL,
 origen_inscripcion_id INT NOT NULL,
 periodo_academico_id INT NOT NULL,
 nivel_id INT NOT NULL,
 carrera_id INT NOT NULL,
 turno NVARCHAR(10) NOT NULL,
 grupo_id INT NULL,
 inscripcion_destino_id INT NULL,
 autorizacion_id INT NOT NULL,
 creado_por_id INT NOT NULL,
 estado NVARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
 academico_hash NVARCHAR(64) NOT NULL,
 snapshot_json NVARCHAR(MAX) NOT NULL,
 cargos_json NVARCHAR(MAX) NOT NULL,
 created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
 updated_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
 CONSTRAINT uq_reinscripcion_idempotencia UNIQUE (idempotencia),
 CONSTRAINT uq_reinscripcion_autorizacion UNIQUE (autorizacion_id),
 CONSTRAINT fk_rp_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
 CONSTRAINT fk_rp_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT fk_rp_ciclo FOREIGN KEY (ciclo_id) REFERENCES ciclos_escolares(id),
 CONSTRAINT fk_rp_origen FOREIGN KEY (origen_inscripcion_id) REFERENCES inscripciones(id),
 CONSTRAINT fk_rp_periodo FOREIGN KEY (periodo_academico_id) REFERENCES periodos_academicos(id),
 CONSTRAINT fk_rp_grupo FOREIGN KEY (grupo_id) REFERENCES grupos(id),
 CONSTRAINT fk_rp_destino FOREIGN KEY (inscripcion_destino_id) REFERENCES inscripciones(id),
 CONSTRAINT fk_rp_autorizacion FOREIGN KEY (autorizacion_id) REFERENCES autorizaciones_reinscripcion(id),
 CONSTRAINT fk_rp_usuario FOREIGN KEY (creado_por_id) REFERENCES usuarios(id)
);
CREATE UNIQUE INDEX uq_reinscripcion_origen ON reinscripciones_periodo(clave_origen) WHERE clave_origen IS NOT NULL;
CREATE INDEX idx_reinscripcion_cohorte ON reinscripciones_periodo(plantel_id,ciclo_id,periodo_academico_id,turno,estado);

-- Extensión de calendario institucional (referencia; usar runner incremental).
-- Aditiva: eventos anteriores conservan marcador NULL; no se crean fechas ni eventos.
CREATE TABLE calendario_marcadores (
 id INT IDENTITY(1,1) PRIMARY KEY,
 plantel_id INT NOT NULL,
 clave NVARCHAR(50) NOT NULL,
 nombre NVARCHAR(150) NOT NULL,
 color NVARCHAR(7) NOT NULL,
 forma NVARCHAR(15) NOT NULL,
 revision INT NOT NULL DEFAULT 1,
 CONSTRAINT fk_calendario_marcador_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT uq_calendario_marcador_plantel UNIQUE (plantel_id, clave)
);
ALTER TABLE eventos_calendario ADD marcador_clave NVARCHAR(50) NULL;

CREATE UNIQUE INDEX uq_alumno_curp ON alumnos(curp) WHERE curp IS NOT NULL;
CREATE UNIQUE INDEX uq_usuario_email ON usuarios(email) WHERE email IS NOT NULL;

-- Incremental: conserva expedientes, calificaciones y respuestas anteriores.
ALTER TABLE configuracion_marca ADD nombre_administrativo NVARCHAR(150) NOT NULL CONSTRAINT df_marca_nombre_admin DEFAULT N'Sistema Escolar Administrativo', nombre_portal_alumno NVARCHAR(150) NOT NULL CONSTRAINT df_marca_nombre_alumno DEFAULT N'Sistema Escolar Portal Alumno';
CREATE TABLE boleta_respuestas (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 inscripcion_id INT NOT NULL, actor_id INT NOT NULL, grupo_materia_id INT NULL,
 idempotencia NVARCHAR(36) NOT NULL, peticion_hash NVARCHAR(64) NOT NULL, version_hash NVARCHAR(64) NOT NULL,
 estado NVARCHAR(12) NOT NULL, firmante_nombre NVARCHAR(150) NOT NULL, firmante_tipo NVARCHAR(10) NOT NULL,
 comentario NVARCHAR(2000) NOT NULL CONSTRAINT df_boleta_respuesta_comentario DEFAULT N'', snapshot_json NVARCHAR(MAX) NULL, created_at DATETIME2 NOT NULL CONSTRAINT df_boleta_respuesta_fecha DEFAULT SYSUTCDATETIME(),
 CONSTRAINT uq_boleta_respuesta_clave UNIQUE(idempotencia),
 CONSTRAINT fk_boleta_respuesta_inscripcion FOREIGN KEY(inscripcion_id) REFERENCES inscripciones(id),
 CONSTRAINT fk_boleta_respuesta_actor FOREIGN KEY(actor_id) REFERENCES usuarios(id),
 CONSTRAINT fk_boleta_respuesta_materia FOREIGN KEY(grupo_materia_id) REFERENCES grupo_materias(id),
 CONSTRAINT ck_boleta_respuesta_estado CHECK(estado IN ('ACEPTADA','REVISION','COMENTARIO')),
 CONSTRAINT ck_boleta_respuesta_firmante CHECK(firmante_tipo IN ('ALUMNO','TUTOR','DOCENTE'))
);
CREATE INDEX idx_boleta_respuesta_inscripcion ON boleta_respuestas(inscripcion_id,id);

-- Seguimiento aditivo, sin cascadas ni cambios de calificaciones.
CREATE TABLE boleta_atenciones (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 respuesta_id INT NOT NULL, actor_id INT NOT NULL, responsable_id INT NOT NULL,
 idempotencia NVARCHAR(36) NOT NULL, peticion_hash NVARCHAR(64) NOT NULL,
 estado NVARCHAR(12) NOT NULL, comentario NVARCHAR(2000) NOT NULL,
 created_at DATETIME2 NOT NULL CONSTRAINT df_boleta_atencion_fecha DEFAULT SYSUTCDATETIME(),
 CONSTRAINT uq_boleta_atencion_clave UNIQUE(idempotencia),
 CONSTRAINT fk_boleta_atencion_respuesta FOREIGN KEY(respuesta_id) REFERENCES boleta_respuestas(id),
 CONSTRAINT fk_boleta_atencion_actor FOREIGN KEY(actor_id) REFERENCES usuarios(id),
 CONSTRAINT fk_boleta_atencion_responsable FOREIGN KEY(responsable_id) REFERENCES usuarios(id),
 CONSTRAINT ck_boleta_atencion_estado CHECK(estado IN ('PENDIENTE','EN_ATENCION','RESUELTA'))
);
CREATE INDEX idx_boleta_atencion_respuesta ON boleta_atenciones(respuesta_id,id);

-- Borradores institucionales: no se generan ni transmiten títulos SEP.
CREATE TABLE titulacion_expedientes (
  id INT IDENTITY(1,1) PRIMARY KEY,
  egreso_id INT NOT NULL,
  carrera_plan_id INT NOT NULL,
  creado_por_id INT NOT NULL,
  estado NVARCHAR(20) NOT NULL CONSTRAINT df_titulacion_estado DEFAULT N'BORRADOR',
  modalidad_rvoe NVARCHAR(20) NOT NULL CONSTRAINT df_titulacion_rvoe DEFAULT N'SIN_DETERMINAR',
  created_at DATETIME2(6) NOT NULL CONSTRAINT df_titulacion_created DEFAULT SYSUTCDATETIME(),
  updated_at DATETIME2(6) NOT NULL CONSTRAINT df_titulacion_updated DEFAULT SYSUTCDATETIME(),
  CONSTRAINT uq_titulacion_egreso_plan UNIQUE (egreso_id, carrera_plan_id),
  CONSTRAINT fk_titulacion_egreso FOREIGN KEY (egreso_id) REFERENCES egresos_alumnos(id),
  CONSTRAINT fk_titulacion_carrera FOREIGN KEY (carrera_plan_id) REFERENCES carreras_planes(id),
  CONSTRAINT fk_titulacion_actor FOREIGN KEY (creado_por_id) REFERENCES usuarios(id)
);
GO
CREATE INDEX idx_titulacion_estado ON titulacion_expedientes(estado, created_at);
GO

-- Solo metadatos de firmantes; NUNCA almacenar claves privadas ni contraseñas aquí.
CREATE TABLE titulacion_firmantes (
  id INT IDENTITY(1,1) PRIMARY KEY,
  plantel_id INT NOT NULL,
  nombre NVARCHAR(160) NOT NULL,
  cargo NVARCHAR(100) NOT NULL,
  curp NVARCHAR(18) NOT NULL,
  vigente_desde DATE NOT NULL,
  vigente_hasta DATE NULL,
  certificado_sha256 NVARCHAR(64) NULL,
  estado NVARCHAR(25) NOT NULL CONSTRAINT df_titulacion_firmante_estado DEFAULT N'PENDIENTE_VALIDACION',
  registrado_por_id INT NOT NULL,
  created_at DATETIME2(6) NOT NULL CONSTRAINT df_titulacion_firmante_created DEFAULT SYSUTCDATETIME(),
  CONSTRAINT fk_titulacion_firmante_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
  CONSTRAINT fk_titulacion_firmante_actor FOREIGN KEY (registrado_por_id) REFERENCES usuarios(id)
);
GO
CREATE INDEX idx_titulacion_firmantes_plantel ON titulacion_firmantes(plantel_id, estado);
GO

-- Identidades de acceso separadas de una persona que estudia y trabaja; sin mover expedientes.
CREATE TABLE usuario_vinculos_persona (
  id INT IDENTITY(1,1) PRIMARY KEY,
  alumno_usuario_id INT NOT NULL,
  personal_usuario_id INT NOT NULL,
  autorizado_por_id INT NOT NULL,
  motivo NVARCHAR(200) NOT NULL,
  created_at DATETIME2(6) NOT NULL CONSTRAINT df_vinculo_created DEFAULT SYSUTCDATETIME(),
  CONSTRAINT uq_vinculo_alumno_usuario UNIQUE (alumno_usuario_id),
  CONSTRAINT uq_vinculo_personal_usuario UNIQUE (personal_usuario_id),
  CONSTRAINT fk_vinculo_alumno_usuario FOREIGN KEY (alumno_usuario_id) REFERENCES usuarios(id),
  CONSTRAINT fk_vinculo_personal_usuario FOREIGN KEY (personal_usuario_id) REFERENCES usuarios(id),
  CONSTRAINT fk_vinculo_autorizado_por FOREIGN KEY (autorizado_por_id) REFERENCES usuarios(id)
);
GO

ALTER TABLE configuracion_marca
  ADD favicon_administrativo_url NVARCHAR(255) NULL,
      favicon_alumno_url NVARCHAR(255) NULL,
      logo_alumno_url NVARCHAR(255) NULL;
GO

CREATE TABLE comunicados_alumnos (
  id INT IDENTITY(1,1) PRIMARY KEY,
  plantel_id INT NOT NULL,
  creado_por_id INT NOT NULL,
  titulo NVARCHAR(150) NOT NULL,
  mensaje NVARCHAR(600) NOT NULL,
  estado NVARCHAR(20) NOT NULL CONSTRAINT df_comunicados_estado DEFAULT 'BORRADOR',
  destinatarios INT NOT NULL CONSTRAINT df_comunicados_destinatarios DEFAULT 0,
  enviado_en DATETIME2(6) NULL,
  created_at DATETIME2(6) NOT NULL CONSTRAINT df_comunicados_created DEFAULT SYSUTCDATETIME(),
  updated_at DATETIME2(6) NOT NULL CONSTRAINT df_comunicados_updated DEFAULT SYSUTCDATETIME(),
  CONSTRAINT fk_comunicados_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
  CONSTRAINT fk_comunicados_creador FOREIGN KEY (creado_por_id) REFERENCES usuarios(id)
);
CREATE INDEX idx_comunicados_plantel_fecha ON comunicados_alumnos (plantel_id, created_at);
GO

-- Cola de notificaciones de seguridad, sin contraseñas, códigos ni correos en la tabla.
CREATE TABLE auth_correo_eventos (
 id NVARCHAR(36) NOT NULL PRIMARY KEY,
 usuario_id INT NOT NULL,
 tipo NVARCHAR(24) NOT NULL,
 estado NVARCHAR(16) NOT NULL DEFAULT 'PENDIENTE',
 intentos INT NOT NULL DEFAULT 0,
 proximo_intento DATETIME2 NOT NULL,
 lease_hasta DATETIME2 NULL,
 claim VARCHAR(36) NULL,
 created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
 CONSTRAINT fk_auth_eventos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
 CONSTRAINT ck_auth_eventos_tipo CHECK (tipo IN ('INGRESO','RECUPERACION_EXITOSA','CAMBIO_PASSWORD')),
 CONSTRAINT ck_auth_eventos_estado CHECK (estado IN ('PENDIENTE','PROCESANDO','ENVIADO','FALLIDO')),
 CONSTRAINT ck_auth_eventos_intentos CHECK (intentos >= 0 AND intentos <= 5)
);
CREATE INDEX idx_auth_eventos_pendientes ON auth_correo_eventos(estado,proximo_intento);

-- El reconocimiento permanece al depurar sesiones vencidas y se elimina con la cuenta.
CREATE TABLE auth_dispositivos_acceso (
  usuario_id INT NOT NULL,
  huella NVARCHAR(64) NOT NULL,
  primer_evento_id NVARCHAR(36) NOT NULL,
  CONSTRAINT pk_auth_dispositivos_acceso PRIMARY KEY (usuario_id, huella),
  CONSTRAINT uq_auth_dispositivos_aviso UNIQUE (primer_evento_id),
  CONSTRAINT fk_auth_dispositivos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

ALTER TABLE configuracion_marca ADD fondo_alumno_url NVARCHAR(255) NULL,
  bienvenida_alumno NVARCHAR(180) NULL,
  descripcion_alumno NVARCHAR(420) NULL,
  aviso_alumno NVARCHAR(360) NULL,
  contacto_alumno NVARCHAR(180) NULL,
  privacidad_alumno NVARCHAR(500) NULL,
  reglamento_alumno NVARCHAR(500) NULL,
  sitio_alumno NVARCHAR(500) NULL;

ALTER TABLE configuracion_marca ADD titulo_boleta NVARCHAR(120) NULL,  pie_boleta NVARCHAR(480) NULL;
ALTER TABLE boleta_respuestas ADD archivo_oficial NVARCHAR(36) NULL;

ALTER TABLE egresos_alumnos ADD finalizado_en DATETIME2 NULL;
CREATE TABLE egreso_documentos (
  id INT IDENTITY(1,1) PRIMARY KEY,
  egreso_id INT NOT NULL REFERENCES egresos_alumnos(id),
  actor_id INT NOT NULL REFERENCES usuarios(id),
  tipo NVARCHAR(24) NOT NULL,
  detalle NVARCHAR(600) NOT NULL,
  contexto NVARCHAR(64) NOT NULL,
  sha256 NVARCHAR(64) NOT NULL,
  clave NVARCHAR(64) NOT NULL UNIQUE,
  mime NVARCHAR(40) NOT NULL,
  created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX idx_egreso_documentos_tipo ON egreso_documentos(egreso_id,tipo,id);

CREATE TABLE egreso_documento_partes (
  id INT IDENTITY(1,1) PRIMARY KEY,
  documento_id INT NOT NULL REFERENCES egreso_documentos(id),
  tipo NVARCHAR(12) NOT NULL,
  orden INT NOT NULL,
  datos NVARCHAR(MAX) NOT NULL
);
CREATE UNIQUE INDEX uq_egreso_documento_partes ON egreso_documento_partes(documento_id,tipo,orden);

CREATE TABLE distribuciones_plan (
  carrera_id INT PRIMARY KEY REFERENCES carreras_planes(id),
  revision INT NOT NULL,
  duracion INT NOT NULL,
  modalidad NVARCHAR(80) NOT NULL,
  periodicidad NVARCHAR(16) NOT NULL,
  fuente NVARCHAR(300) NOT NULL,
  materias NVARCHAR(MAX) NOT NULL
);

CREATE TABLE distribuciones_periodo (
  periodo_academico_id INT PRIMARY KEY,
  revision INT NOT NULL,
  materias NVARCHAR(MAX) NOT NULL,
  FOREIGN KEY (periodo_academico_id) REFERENCES periodos_academicos(id)
);

CREATE TABLE rvoe_versiones (
 id INT IDENTITY(1,1) PRIMARY KEY, carrera_id INT NOT NULL, numero NVARCHAR(40) NOT NULL,
 desde DATE NOT NULL, evidencia NVARCHAR(300) NOT NULL, usuario_id INT NOT NULL,
 UNIQUE (carrera_id,desde), FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id),
 FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE TABLE resoluciones_estudios (
 id INT IDENTITY(1,1) PRIMARY KEY, alumno_id INT NOT NULL, carrera_id INT NOT NULL, materia_id INT NOT NULL,
 tipo NVARCHAR(20) NOT NULL, folio NVARCHAR(80) NOT NULL, fecha DATE NOT NULL,
 procedencia NVARCHAR(300) NOT NULL, usuario_id INT NOT NULL,
 autoridad_emisora NVARCHAR(300) NULL, referencia_documental NVARCHAR(300) NULL,
 revision_documental NVARCHAR(20) NULL, revision_numero INT NOT NULL DEFAULT 0, revision_evidencia NVARCHAR(300) NULL,
 revision_usuario_id INT NULL, revision_fecha DATETIME2 NULL,
 UNIQUE (alumno_id,carrera_id,materia_id,folio), FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id),
 FOREIGN KEY (alumno_id) REFERENCES alumnos(id), FOREIGN KEY (materia_id) REFERENCES materias(id),
 FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

CREATE TABLE certificacion_planes (
 id INT IDENTITY(1,1) PRIMARY KEY, carrera_id INT NOT NULL UNIQUE, revision INT NOT NULL,
 decimales_promedio INT NOT NULL, evidencia NVARCHAR(300) NOT NULL, asignaturas NVARCHAR(MAX) NOT NULL,
 FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id)
);

CREATE TABLE distribuciones_plan_historial (
  carrera_id INT NOT NULL,
  revision INT NOT NULL,
  duracion INT NOT NULL,
  modalidad NVARCHAR(80) NOT NULL,
  periodicidad NVARCHAR(16) NOT NULL,
  fuente NVARCHAR(300) NOT NULL,
  materias NVARCHAR(MAX) NOT NULL,
  usuario_id INT NULL,
  fecha DATETIME2 NULL,
  PRIMARY KEY (carrera_id,revision),
  FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

CREATE TABLE revisiones_curriculares_alumno (
  alumno_id INT NOT NULL,
  carrera_id INT NOT NULL,
  revision INT NOT NULL,
  evidencia NVARCHAR(300) NOT NULL,
  usuario_id INT NOT NULL,
  fecha DATETIME2 NOT NULL,
  PRIMARY KEY (alumno_id,carrera_id),
  FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
  FOREIGN KEY (carrera_id,revision) REFERENCES distribuciones_plan_historial(carrera_id,revision),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

-- Verificación en dos pasos del personal. Aditiva: ninguna cuenta queda obligada por aplicarla.
CREATE TABLE auth_segundo_factor (
  usuario_id INT NOT NULL,
  secreto NVARCHAR(160) NOT NULL,
  activo BIT NOT NULL DEFAULT 0,
  ultimo_paso INT NOT NULL DEFAULT 0,
  intentos INT NOT NULL DEFAULT 0,
  bloqueado_hasta DATETIME2 NULL,
  CONSTRAINT pk_auth_segundo_factor PRIMARY KEY (usuario_id),
  CONSTRAINT fk_auth_segundo_factor_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE auth_codigos_recuperacion (
  usuario_id INT NOT NULL,
  huella NVARCHAR(64) NOT NULL,
  CONSTRAINT pk_auth_codigos_recuperacion PRIMARY KEY (usuario_id, huella),
  CONSTRAINT fk_auth_codigos_recuperacion_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE salones (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 plantel_id INT NOT NULL,
 nombre NVARCHAR(60) NOT NULL,
 capacidad INT NULL,
 activo BIT NOT NULL DEFAULT 1,
 CONSTRAINT uq_salon_plantel_nombre UNIQUE (plantel_id,nombre),
 CONSTRAINT fk_salon_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT ck_salon_capacidad CHECK (capacidad IS NULL OR capacidad BETWEEN 1 AND 10000)
);
CREATE TABLE horarios_clase (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 grupo_materia_id INT NOT NULL,
 salon_id INT NULL,
 dia_semana INT NOT NULL,
 inicio_minuto INT NOT NULL,
 fin_minuto INT NOT NULL,
 CONSTRAINT fk_horario_clase FOREIGN KEY (grupo_materia_id) REFERENCES grupo_materias(id) ON DELETE CASCADE,
 CONSTRAINT fk_horario_salon FOREIGN KEY (salon_id) REFERENCES salones(id),
 CONSTRAINT ck_horario_dia CHECK (dia_semana BETWEEN 1 AND 7),
 CONSTRAINT ck_horario_intervalo CHECK (inicio_minuto >= 0 AND fin_minuto > inicio_minuto AND fin_minuto < 1440)
);
CREATE INDEX idx_horario_clase ON horarios_clase(grupo_materia_id);
CREATE INDEX idx_horario_salon_dia ON horarios_clase(salon_id,dia_semana);

-- Índices por clase, alumno y usuario.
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
CREATE INDEX idx_alumnos_plantel ON alumnos(plantel_id);
CREATE INDEX idx_eventos_plantel ON eventos_calendario(plantel_id);
CREATE INDEX idx_eventos_fecha_inicio ON eventos_calendario(fecha_inicio);
