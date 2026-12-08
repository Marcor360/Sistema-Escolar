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

GO
-- Conserva únicamente la revisión disponible, sin inferir fecha, actor ni versiones anteriores.
INSERT INTO distribuciones_plan_historial (carrera_id,revision,duracion,modalidad,periodicidad,fuente,materias,usuario_id,fecha)
SELECT carrera_id,revision,duracion,modalidad,periodicidad,fuente,materias,NULL,NULL
FROM distribuciones_plan;
