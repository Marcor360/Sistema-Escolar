CREATE TABLE documentos_emitidos (
 id INT AUTO_INCREMENT NOT NULL PRIMARY KEY,
 codigo CHAR(32) NOT NULL,
 tipo VARCHAR(20) NOT NULL,
 alumno_id INT NOT NULL,
 plantel_id INT NOT NULL,
 contenido_json TEXT NOT NULL,
 emitido_por_id INT NOT NULL,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 cancelado_en DATETIME(6) NULL,
 cancelado_por_id INT NULL,
 motivo_cancelacion VARCHAR(300) NULL,
 CONSTRAINT uq_documento_codigo UNIQUE (codigo),
 CONSTRAINT fk_documento_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
 CONSTRAINT fk_documento_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT fk_documento_emisor FOREIGN KEY (emitido_por_id) REFERENCES usuarios(id),
 CONSTRAINT fk_documento_cancela FOREIGN KEY (cancelado_por_id) REFERENCES usuarios(id),
 CONSTRAINT ck_documento_tipo CHECK (tipo IN ('CONSTANCIA','KARDEX'))
);
CREATE INDEX idx_documento_alumno ON documentos_emitidos(alumno_id,id);
