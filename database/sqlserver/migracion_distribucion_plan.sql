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
 UNIQUE (alumno_id,carrera_id,materia_id,folio), FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id),
 FOREIGN KEY (alumno_id) REFERENCES alumnos(id), FOREIGN KEY (materia_id) REFERENCES materias(id),
 FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

CREATE TABLE certificacion_planes (
 id INT IDENTITY(1,1) PRIMARY KEY, carrera_id INT NOT NULL UNIQUE, revision INT NOT NULL,
 decimales_promedio INT NOT NULL, evidencia NVARCHAR(300) NOT NULL, asignaturas NVARCHAR(MAX) NOT NULL,
 FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id)
);
