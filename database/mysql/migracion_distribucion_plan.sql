CREATE TABLE distribuciones_plan (
  carrera_id INT PRIMARY KEY,
  revision INT NOT NULL,
  duracion INT NOT NULL,
  modalidad VARCHAR(80) NOT NULL,
  periodicidad VARCHAR(16) NOT NULL,
  fuente VARCHAR(300) NOT NULL,
  materias LONGTEXT NOT NULL,
  FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id)
);

CREATE TABLE distribuciones_periodo (
  periodo_academico_id INT PRIMARY KEY,
  revision INT NOT NULL,
  materias LONGTEXT NOT NULL,
  FOREIGN KEY (periodo_academico_id) REFERENCES periodos_academicos(id)
);

CREATE TABLE rvoe_versiones (
 id INT AUTO_INCREMENT PRIMARY KEY, carrera_id INT NOT NULL, numero VARCHAR(40) NOT NULL,
 desde DATE NOT NULL, evidencia VARCHAR(300) NOT NULL, usuario_id INT NOT NULL,
 UNIQUE (carrera_id,desde), FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id),
 FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE TABLE resoluciones_estudios (
 id INT AUTO_INCREMENT PRIMARY KEY, alumno_id INT NOT NULL, carrera_id INT NOT NULL, materia_id INT NOT NULL,
 tipo VARCHAR(20) NOT NULL, folio VARCHAR(80) NOT NULL, fecha DATE NOT NULL,
 procedencia VARCHAR(300) NOT NULL, usuario_id INT NOT NULL,
 UNIQUE (alumno_id,carrera_id,materia_id,folio), FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id),
 FOREIGN KEY (alumno_id) REFERENCES alumnos(id), FOREIGN KEY (materia_id) REFERENCES materias(id),
 FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

CREATE TABLE certificacion_planes (
 id INT AUTO_INCREMENT PRIMARY KEY, carrera_id INT NOT NULL UNIQUE, revision INT NOT NULL,
 decimales_promedio INT NOT NULL, evidencia VARCHAR(300) NOT NULL, asignaturas LONGTEXT NOT NULL,
 FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id)
);
