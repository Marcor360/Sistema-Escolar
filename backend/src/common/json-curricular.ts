import type { NestExpressApplication } from '@nestjs/platform-express';
import { json } from 'express';
import type { NextFunction, Request, Response } from 'express';

/** Nest detecta los parsers existentes por nombre; el wrapper evita que el parser
 * de una sola ruta sustituya accidentalmente al parser JSON global. */
export function configurarJsonCurricular(app: NestExpressApplication): void {
  const parser = json({ limit: '2mb' });
  app.use('/api/academico/catalogos/carreras/:id/distribucion',
    function jsonDistribucionCurricular(req: Request, res: Response, next: NextFunction) {
      parser(req, res, next);
    });
}
