CREATE TABLE documentos_emitidos (
 id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
 codigo CHAR(32) NOT NULL,
 tipo NVARCHAR(20) NOT NULL,
 alumno_id INT NOT NULL,
 plantel_id INT NOT NULL,
 contenido_json NVARCHAR(MAX) NOT NULL,
 emitido_por_id INT NOT NULL,
 created_at DATETIME2 NOT NULL CONSTRAINT df_documento_fecha DEFAULT SYSUTCDATETIME(),
 cancelado_en DATETIME2 NULL,
 cancelado_por_id INT NULL,
 motivo_cancelacion NVARCHAR(300) NULL,
 CONSTRAINT uq_documento_codigo UNIQUE (codigo),
 CONSTRAINT fk_documento_alumno FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
 CONSTRAINT fk_documento_plantel FOREIGN KEY (plantel_id) REFERENCES planteles(id),
 CONSTRAINT fk_documento_emisor FOREIGN KEY (emitido_por_id) REFERENCES usuarios(id),
 CONSTRAINT fk_documento_cancela FOREIGN KEY (cancelado_por_id) REFERENCES usuarios(id),
 CONSTRAINT ck_documento_tipo CHECK (tipo IN (N'CONSTANCIA',N'KARDEX'))
);
CREATE INDEX idx_documento_alumno ON documentos_emitidos(alumno_id,id);
