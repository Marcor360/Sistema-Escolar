CREATE TABLE salones (
 id INT AUTO_INCREMENT NOT NULL PRIMARY KEY,
 plantel_id INT NOT NULL,
 nombre VARCHAR(60) NOT NULL,
 capacidad INT NULL,
 activo TINYINT(1) NOT NULL DEFAULT 1,
 CONSTRAINT uq_salon_plantel_nombre UNIQUE (plantel_id,nombre),
 CONSTRAINT fk_salon_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT ck_salon_capacidad CHECK (capacidad IS NULL OR capacidad BETWEEN 1 AND 10000)
);
CREATE TABLE horarios_clase (
 id INT AUTO_INCREMENT NOT NULL PRIMARY KEY,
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
