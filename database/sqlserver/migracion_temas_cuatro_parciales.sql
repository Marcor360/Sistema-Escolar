-- Las clases con cuatro parciales también publican temas del cuarto.
ALTER TABLE temas DROP CONSTRAINT ck_tema_numeros;
ALTER TABLE temas ADD CONSTRAINT ck_tema_numeros CHECK (indice BETWEEN 1 AND 10000 AND revision >= 1 AND (parcial IS NULL OR parcial BETWEEN 1 AND 4));
