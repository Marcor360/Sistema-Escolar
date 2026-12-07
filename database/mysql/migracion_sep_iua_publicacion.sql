-- Solo publicaciones aprobadas; no crea grupos ni modifica expedientes previos.
CREATE TABLE sep_iua_publicaciones (
 carrera_id INT NOT NULL PRIMARY KEY,
 lote CHAR(64) NOT NULL,
 id_institucion VARCHAR(20) NOT NULL,
 id_carrera INT NOT NULL,
 fila_campus INT NOT NULL,
 no_rvoe VARCHAR(40) NOT NULL,
 evidencia VARCHAR(300) NOT NULL,
 usuario_id INT NOT NULL,
 fecha DATETIME NOT NULL,
 UNIQUE (lote,id_institucion,id_carrera),
 FOREIGN KEY (carrera_id) REFERENCES carreras_planes(id),
 FOREIGN KEY (lote,id_institucion,id_carrera) REFERENCES sep_iua_v2_carreras(lote,id_institucion,id_carrera),
 FOREIGN KEY (lote,fila_campus,id_institucion) REFERENCES sep_iua_v2_campus(lote,fila_origen,id_institucion),
 FOREIGN KEY (lote,no_rvoe) REFERENCES sep_iua_v2_rvoe(lote,no_rvoe),
 FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
CREATE TABLE sep_iua_malla (
 carrera_id INT NOT NULL,
 materia_id INT NOT NULL,
 id_asignatura INT NOT NULL,
 clave_oficial VARCHAR(40) NOT NULL,
 PRIMARY KEY (carrera_id,materia_id),
 UNIQUE (carrera_id,id_asignatura),
 FOREIGN KEY (carrera_id) REFERENCES sep_iua_publicaciones(carrera_id),
 FOREIGN KEY (materia_id) REFERENCES materias(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
