-- Referencia institucional por lote. No modifica catálogos operativos. Sin CURP ni datos precargados.
CREATE TABLE sep_iua_v2_lotes (
  lote CHAR(64) NOT NULL PRIMARY KEY, archivo NVARCHAR(255) NOT NULL, fecha_carga DATETIME2 NOT NULL
);

CREATE TABLE sep_iua_v2_instituciones (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, id_institucion NVARCHAR(20) NOT NULL, descripcion NVARCHAR(300) NULL, PRIMARY KEY (lote,id_institucion), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote)
);

CREATE TABLE sep_iua_v2_catalogos (
  lote CHAR(64) NOT NULL, tipo NVARCHAR(30) NOT NULL, id_oficial NVARCHAR(20) NOT NULL, descripcion NVARCHAR(300) NOT NULL, abreviatura NVARCHAR(30) NULL, nota NVARCHAR(MAX) NULL, hoja_origen NVARCHAR(50) NOT NULL, fila_origen INT NOT NULL, PRIMARY KEY (lote,tipo,id_oficial), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote)
);

CREATE TABLE sep_iua_v2_instrucciones (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, numero INT NOT NULL, campo NVARCHAR(100) NOT NULL, obligatorio NVARCHAR(10) NOT NULL, descripcion NVARCHAR(MAX) NOT NULL, hojas NVARCHAR(MAX) NOT NULL, PRIMARY KEY (lote,fila_origen), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote)
);

CREATE TABLE sep_iua_v2_notas_layout (
  lote CHAR(64) NOT NULL, hoja_origen NVARCHAR(50) NOT NULL, celda_origen NVARCHAR(12) NOT NULL, texto NVARCHAR(MAX) NOT NULL, PRIMARY KEY (lote,hoja_origen,celda_origen), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote)
);

CREATE TABLE sep_iua_v2_campus (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, id_institucion NVARCHAR(20) NOT NULL, clave_campus NVARCHAR(20) NULL, descripcion NVARCHAR(150) NOT NULL, PRIMARY KEY (lote,fila_origen), UNIQUE (lote,id_institucion,clave_campus), UNIQUE (lote,fila_origen,id_institucion), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote), FOREIGN KEY (lote,id_institucion) REFERENCES sep_iua_v2_instituciones(lote,id_institucion)
);

CREATE TABLE sep_iua_v2_carreras (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, id_institucion NVARCHAR(20) NOT NULL, id_nivel NVARCHAR(20) NOT NULL, id_carrera INT NOT NULL, clave_carrera NVARCHAR(20) NULL, descripcion NVARCHAR(150) NOT NULL, PRIMARY KEY (lote,id_institucion,id_carrera), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote), FOREIGN KEY (lote,id_institucion) REFERENCES sep_iua_v2_instituciones(lote,id_institucion)
);

CREATE TABLE sep_iua_v2_asignaturas (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, id_institucion NVARCHAR(20) NOT NULL, id_carrera INT NOT NULL, id_asignatura INT NOT NULL, clave_asignatura NVARCHAR(40) NOT NULL, descripcion NVARCHAR(300) NOT NULL, nota_origen NVARCHAR(MAX) NULL, PRIMARY KEY (lote,id_institucion,id_carrera,id_asignatura), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote), FOREIGN KEY (lote,id_institucion,id_carrera) REFERENCES sep_iua_v2_carreras(lote,id_institucion,id_carrera)
);

CREATE TABLE sep_iua_v2_rvoe (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, no_rvoe NVARCHAR(40) NOT NULL, fecha_rvoe DATE NOT NULL, fecha_origen NVARCHAR(30) NOT NULL, calif_minima DECIMAL(4,1) NOT NULL, calif_maxima DECIMAL(4,1) NOT NULL, minima_aprobatoria DECIMAL(4,1) NOT NULL, PRIMARY KEY (lote,no_rvoe), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote), CHECK (calif_minima <= minima_aprobatoria AND minima_aprobatoria <= calif_maxima)
);

CREATE TABLE sep_iua_v2_programas (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, id_institucion NVARCHAR(20) NOT NULL, clave_campus NVARCHAR(20) NULL, id_asignatura INT NOT NULL, id_carrera INT NOT NULL, no_rvoe NVARCHAR(40) NOT NULL, fecha_rvoe DATE NOT NULL, fecha_origen NVARCHAR(30) NOT NULL, clave_plan NVARCHAR(40) NOT NULL, responsable_informado BIT NOT NULL, PRIMARY KEY (lote,id_institucion,id_carrera,id_asignatura), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote), CHECK (responsable_informado IN (0,1)), FOREIGN KEY (lote,id_institucion,id_carrera,id_asignatura) REFERENCES sep_iua_v2_asignaturas(lote,id_institucion,id_carrera,id_asignatura), FOREIGN KEY (lote,id_institucion,clave_campus) REFERENCES sep_iua_v2_campus(lote,id_institucion,clave_campus), FOREIGN KEY (lote,no_rvoe) REFERENCES sep_iua_v2_rvoe(lote,no_rvoe)
);

CREATE TABLE sep_iua_v2_oferta_propuesta (
  lote CHAR(64) NOT NULL, fila_campus_destino INT NOT NULL, id_institucion NVARCHAR(20) NOT NULL, id_carrera_origen INT NOT NULL, rvoe_referencia NVARCHAR(40) NOT NULL, clave_plan_referencia NVARCHAR(40) NOT NULL, estado NVARCHAR(30) NOT NULL DEFAULT 'PENDIENTE_VALIDACION', PRIMARY KEY (lote,fila_campus_destino,id_institucion,id_carrera_origen), FOREIGN KEY (lote,fila_campus_destino,id_institucion) REFERENCES sep_iua_v2_campus(lote,fila_origen,id_institucion), FOREIGN KEY (lote,id_institucion,id_carrera_origen) REFERENCES sep_iua_v2_carreras(lote,id_institucion,id_carrera), FOREIGN KEY (lote,rvoe_referencia) REFERENCES sep_iua_v2_rvoe(lote,no_rvoe), CHECK (estado = 'PENDIENTE_VALIDACION')
);
