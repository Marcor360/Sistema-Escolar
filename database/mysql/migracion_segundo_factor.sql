-- Verificación en dos pasos del personal. Aditiva: ninguna cuenta queda obligada por aplicarla.
CREATE TABLE auth_segundo_factor (
  usuario_id INT NOT NULL,
  secreto VARCHAR(160) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT FALSE,
  ultimo_paso INT NOT NULL DEFAULT 0,
  intentos INT NOT NULL DEFAULT 0,
  bloqueado_hasta DATETIME NULL,
  CONSTRAINT pk_auth_segundo_factor PRIMARY KEY (usuario_id),
  CONSTRAINT fk_auth_segundo_factor_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE auth_codigos_recuperacion (
  usuario_id INT NOT NULL,
  huella VARCHAR(64) NOT NULL,
  CONSTRAINT pk_auth_codigos_recuperacion PRIMARY KEY (usuario_id, huella),
  CONSTRAINT fk_auth_codigos_recuperacion_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;
