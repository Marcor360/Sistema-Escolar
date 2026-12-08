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
