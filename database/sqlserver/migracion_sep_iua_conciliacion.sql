-- Conciliación explícita; no cambia identificadores ni registros históricos.
CREATE TABLE sep_iua_campus_vinculos (
 lote CHAR(64) NOT NULL, fila_campus INT NOT NULL, id_institucion NVARCHAR(20) NOT NULL, plantel_id INT NOT NULL,
 evidencia NVARCHAR(300) NOT NULL, usuario_id INT NOT NULL, fecha DATETIME2 NOT NULL,
 PRIMARY KEY (lote,fila_campus,id_institucion), UNIQUE (lote,plantel_id),
 FOREIGN KEY (lote,fila_campus,id_institucion) REFERENCES sep_iua_v2_campus(lote,fila_origen,id_institucion),
 FOREIGN KEY (plantel_id) REFERENCES planteles(id), FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE TABLE sep_iua_nivel_vinculos (
 lote CHAR(64) NOT NULL, fila_campus INT NOT NULL, id_institucion NVARCHAR(20) NOT NULL, id_nivel NVARCHAR(20) NOT NULL,
 nivel_id INT NOT NULL, usuario_id INT NOT NULL, fecha DATETIME2 NOT NULL,
 PRIMARY KEY (lote,fila_campus,id_institucion,id_nivel), UNIQUE (lote,nivel_id),
 FOREIGN KEY (lote,fila_campus,id_institucion) REFERENCES sep_iua_campus_vinculos(lote,fila_campus,id_institucion),
 FOREIGN KEY (nivel_id) REFERENCES niveles_academicos(id), FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
