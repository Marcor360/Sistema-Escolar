import 'dotenv/config'; // primero: garantiza process.env para módulos evaluados al importar
import 'reflect-metadata';
import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { configurarJsonCurricular } from './common/json-curricular';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { mkdirSync } from 'fs';
import { uploadsPath } from './common/uploads-path';
import { AppModule } from './app.module';
import { version } from '../package.json';

async function bootstrap() {
  const uploadsDir = uploadsPath();
  mkdirSync(uploadsDir, { recursive: true }); // Multer no crea el destino por sí solo

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.use((req: Request, res: Response, next: NextFunction) => {
    const recibido = req.header('x-request-id');
    const requestId = recibido && /^[a-zA-Z0-9_-]{1,64}$/.test(recibido) ? recibido : randomUUID();
    const inicio = Date.now(); res.setHeader('x-request-id', requestId);
    res.on('finish', () => Logger.log(JSON.stringify({ requestId, metodo: req.method,
      ruta: req.route?.path ?? 'ruta-no-encontrada', estado: res.statusCode, duracionMs: Date.now() - inicio }), 'HTTP'));
    next();
  });
  app.set('trust proxy', 'loopback'); // IIS/ARR local: conserva IP del cliente para throttling.

  // Encabezados de seguridad
  app.use(helmet({ contentSecurityPolicy: false }));
  // Ninguna respuesta de la API ni archivo servido debe aparecer en buscadores.
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    next();
  });
  // Los controladores públicos pueden definir una política explícita; los datos
  // autenticados no se conservan en caché HTTP por defecto.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'private, no-store');
    next();
  });

  // CORS: en producción, restringir con CORS_ORIGINS=https://portal.midominio.mx,https://otro
  const origenes = process.env.CORS_ORIGINS?.split(',').map((o) => o.trim());
  app.enableCors({
    credentials: true,
    origin: origenes?.filter(Boolean).length
      ? origenes.filter(Boolean)
      : process.env.NODE_ENV === 'production' ? false : 'http://localhost:5173',
  });

  configurarJsonCurricular(app);
  app.setGlobalPrefix('api', { exclude: [{ path: 'uploads/:filename', method: RequestMethod.GET }] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Documentación interactiva solo fuera de producción
  if (process.env.NODE_ENV !== 'production') {
    const swagger = new DocumentBuilder()
      .setTitle('Sistema Escolar MVP')
      .setDescription('API académica, administrativa y financiera')
      .setVersion(version)
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swagger));
  }

  // Al detener el servicio, termina las peticiones en curso y cierra tareas y conexiones.
  app.enableShutdownHooks();

  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  await app.listen(port, host);
  Logger.log(`API en http://${host}:${port}/api`, 'Bootstrap');
}
bootstrap();
