import 'reflect-metadata';
import { Body, Controller, Module, Patch, Post, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { IsString } from 'class-validator';
import { LoginDto } from '../auth/dto/auth.dto';
import { configurarJsonCurricular } from './json-curricular';

class CuerpoDto {
  @IsString() contenido!: string;
}

@Controller()
class PruebaController {
  @Post('auth/login')
  login(@Body() dto: LoginDto) { return { email: dto.email, recibido: dto.password === 'clave-sintetica' }; }

  @Post('otra')
  otra(@Body() dto: CuerpoDto) { return { longitud: dto.contenido.length }; }

  @Patch('academico/catalogos/carreras/:id/distribucion')
  distribucion(@Body() dto: CuerpoDto) { return { longitud: dto.contenido.length }; }
}

@Module({ controllers: [PruebaController] })
class PruebaModule {}

describe('Parser JSON de arranque HTTP', () => {
  let app: NestExpressApplication;
  let base: string;
  beforeAll(async () => {
    app = await NestFactory.create<NestExpressApplication>(PruebaModule, { logger: false });
    configurarJsonCurricular(app);
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0, '127.0.0.1');
    base = (await app.getUrl()) + '/api';
  });
  afterAll(async () => { await app?.close(); });

  const enviar = (ruta: string, cuerpo: unknown, method = 'POST') =>
    fetch(base + ruta, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) });

  it('conserva el JSON global y la validación de login', async () => {
    const respuesta = await enviar('/auth/login', { email: 'QA@example.invalid', password: 'clave-sintetica' });
    expect(respuesta.status).toBe(201);
    expect(await respuesta.json()).toEqual({ email: 'qa@example.invalid', recibido: true });
    expect((await enviar('/auth/login', {})).status).toBe(400);
    expect((await enviar('/auth/login', { email: 'qa@example.invalid', password: 123 })).status).toBe(400);
    const otra = await enviar('/otra', { contenido: 'hola' });
    expect(otra.status).toBe(201);
    expect(await otra.json()).toEqual({ longitud: 4 });
  });

  it('mantiene el límite ampliado solo en la distribución curricular', async () => {
    const cuerpo = { contenido: 'a'.repeat(150 * 1024) };
    const respuesta = await enviar('/academico/catalogos/carreras/1/distribucion', cuerpo, 'PATCH');
    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({ longitud: cuerpo.contenido.length });
    expect((await enviar('/otra', cuerpo)).status).toBe(413);
    expect((await enviar('/academico/catalogos/carreras/1/distribucion', { contenido: 'a'.repeat(2 * 1024 * 1024) }, 'PATCH')).status).toBe(413);
  });
});
