-- Referencia institucional por lote. No modifica catálogos operativos. Sin CURP ni datos precargados.
CREATE TABLE sep_iua_v2_lotes (
  lote CHAR(64) NOT NULL PRIMARY KEY, archivo VARCHAR(255) NOT NULL, fecha_carga DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE sep_iua_v2_instituciones (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, id_institucion VARCHAR(20) NOT NULL, descripcion VARCHAR(300) NULL, PRIMARY KEY (lote,id_institucion), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE sep_iua_v2_catalogos (
  lote CHAR(64) NOT NULL, tipo VARCHAR(30) NOT NULL, id_oficial VARCHAR(20) NOT NULL, descripcion VARCHAR(300) NOT NULL, abreviatura VARCHAR(30) NULL, nota TEXT NULL, hoja_origen VARCHAR(50) NOT NULL, fila_origen INT NOT NULL, PRIMARY KEY (lote,tipo,id_oficial), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE sep_iua_v2_instrucciones (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, numero INT NOT NULL, campo VARCHAR(100) NOT NULL, obligatorio VARCHAR(10) NOT NULL, descripcion TEXT NOT NULL, hojas TEXT NOT NULL, PRIMARY KEY (lote,fila_origen), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE sep_iua_v2_notas_layout (
  lote CHAR(64) NOT NULL, hoja_origen VARCHAR(50) NOT NULL, celda_origen VARCHAR(12) NOT NULL, texto TEXT NOT NULL, PRIMARY KEY (lote,hoja_origen,celda_origen), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE sep_iua_v2_campus (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, id_institucion VARCHAR(20) NOT NULL, clave_campus VARCHAR(20) NULL, descripcion VARCHAR(150) NOT NULL, PRIMARY KEY (lote,fila_origen), UNIQUE (lote,id_institucion,clave_campus), UNIQUE (lote,fila_origen,id_institucion), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote), FOREIGN KEY (lote,id_institucion) REFERENCES sep_iua_v2_instituciones(lote,id_institucion)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE sep_iua_v2_carreras (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, id_institucion VARCHAR(20) NOT NULL, id_nivel VARCHAR(20) NOT NULL, id_carrera INT NOT NULL, clave_carrera VARCHAR(20) NULL, descripcion VARCHAR(150) NOT NULL, PRIMARY KEY (lote,id_institucion,id_carrera), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote), FOREIGN KEY (lote,id_institucion) REFERENCES sep_iua_v2_instituciones(lote,id_institucion)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE sep_iua_v2_asignaturas (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, id_institucion VARCHAR(20) NOT NULL, id_carrera INT NOT NULL, id_asignatura INT NOT NULL, clave_asignatura VARCHAR(40) NOT NULL, descripcion VARCHAR(300) NOT NULL, nota_origen TEXT NULL, PRIMARY KEY (lote,id_institucion,id_carrera,id_asignatura), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote), FOREIGN KEY (lote,id_institucion,id_carrera) REFERENCES sep_iua_v2_carreras(lote,id_institucion,id_carrera)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE sep_iua_v2_rvoe (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, no_rvoe VARCHAR(40) NOT NULL, fecha_rvoe DATE NOT NULL, fecha_origen VARCHAR(30) NOT NULL, calif_minima DECIMAL(4,1) NOT NULL, calif_maxima DECIMAL(4,1) NOT NULL, minima_aprobatoria DECIMAL(4,1) NOT NULL, PRIMARY KEY (lote,no_rvoe), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote), CHECK (calif_minima <= minima_aprobatoria AND minima_aprobatoria <= calif_maxima)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE sep_iua_v2_programas (
  lote CHAR(64) NOT NULL, fila_origen INT NOT NULL, id_institucion VARCHAR(20) NOT NULL, clave_campus VARCHAR(20) NULL, id_asignatura INT NOT NULL, id_carrera INT NOT NULL, no_rvoe VARCHAR(40) NOT NULL, fecha_rvoe DATE NOT NULL, fecha_origen VARCHAR(30) NOT NULL, clave_plan VARCHAR(40) NOT NULL, responsable_informado TINYINT(1) NOT NULL, PRIMARY KEY (lote,id_institucion,id_carrera,id_asignatura), FOREIGN KEY (lote) REFERENCES sep_iua_v2_lotes(lote), CHECK (responsable_informado IN (0,1)), FOREIGN KEY (lote,id_institucion,id_carrera,id_asignatura) REFERENCES sep_iua_v2_asignaturas(lote,id_institucion,id_carrera,id_asignatura), FOREIGN KEY (lote,id_institucion,clave_campus) REFERENCES sep_iua_v2_campus(lote,id_institucion,clave_campus), FOREIGN KEY (lote,no_rvoe) REFERENCES sep_iua_v2_rvoe(lote,no_rvoe)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE sep_iua_v2_oferta_propuesta (
  lote CHAR(64) NOT NULL, fila_campus_destino INT NOT NULL, id_institucion VARCHAR(20) NOT NULL, id_carrera_origen INT NOT NULL, rvoe_referencia VARCHAR(40) NOT NULL, clave_plan_referencia VARCHAR(40) NOT NULL, estado VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE_VALIDACION', PRIMARY KEY (lote,fila_campus_destino,id_institucion,id_carrera_origen), FOREIGN KEY (lote,fila_campus_destino,id_institucion) REFERENCES sep_iua_v2_campus(lote,fila_origen,id_institucion), FOREIGN KEY (lote,id_institucion,id_carrera_origen) REFERENCES sep_iua_v2_carreras(lote,id_institucion,id_carrera), FOREIGN KEY (lote,rvoe_referencia) REFERENCES sep_iua_v2_rvoe(lote,no_rvoe), CHECK (estado = 'PENDIENTE_VALIDACION')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
