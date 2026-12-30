import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { constants, promises as fs } from 'fs';
import { randomUUID } from 'crypto';
import { join } from 'path';
import { uploadsPath } from '../common/uploads-path';
import { validarContenidoArchivo } from '../common/validar-archivo';
import { Repository } from 'typeorm';
import { programarLimpieza } from '../archivos/archivo-limpieza.service';
import { ConfiguracionMarca } from '../entities';
import { ActualizarMarcaDto, ActualizarOpcionesGlobalesDto, MarcaPublicaDto } from './configuracion.dto';

/** Asocia una copia PNG validada con el WebP publicado, sin aceptar nombres ajenos. */
export function nombreLogoPdf(logoUrl: string): string {
  if (!/^\/uploads\/marca-logo-[0-9a-f-]+\.webp$/i.test(logoUrl)) throw new BadRequestException('Logo institucional inválido');
  return logoUrl.slice('/uploads/'.length).replace(/\.webp$/i, '.png');
}

/** Todas las sesiones web y móviles abiertas consultan la marca cada minuto. */
const VIGENCIA_MARCA_MS = 30_000;

const VALORES_INICIALES = {
  id: 1,
  nombreInstitucion: 'Sistema Escolar',
  nombreAdministrativo: 'Sistema Escolar Administrativo',
  nombrePortalAlumno: 'Sistema Escolar Portal Alumno',
  nombreCorto: 'SE',
  logoUrl: null as string | null,
  faviconAdministrativoUrl: null as string | null,
  faviconAlumnoUrl: null as string | null,
  logoAlumnoUrl: null as string | null,
  colorPrimario: '#14343B',
  colorAcento: '#C79A3C',
  mensajeBienvenida: '',
  tamanoLogo: 'NORMAL' as const,
};

@Injectable()
export class ConfiguracionService {
  constructor(@InjectRepository(ConfiguracionMarca) private readonly repo: Repository<ConfiguracionMarca>) {}

  private marcaEnMemoria: { valor: Promise<MarcaPublicaDto>; vence: number } | null = null;

  /** La vigencia corta acota el desfase si hay varias instancias; esta se actualiza al guardar. */
  obtener(): Promise<MarcaPublicaDto> {
    if (this.marcaEnMemoria && Date.now() < this.marcaEnMemoria.vence) return this.marcaEnMemoria.valor;
    const valor = this.leer();
    const entrada = { valor, vence: Date.now() + VIGENCIA_MARCA_MS };
    this.marcaEnMemoria = entrada;
    // Un fallo de lectura no se conserva: la siguiente consulta vuelve a la base.
    valor.catch(() => { if (this.marcaEnMemoria === entrada) this.marcaEnMemoria = null; });
    return valor;
  }

  private async leer(): Promise<MarcaPublicaDto> {
    let marca = await this.repo.findOne({ where: { id: 1 } });
    if (!marca) marca = await this.repo.save(this.repo.create(VALORES_INICIALES));
    return this.aPublica(marca);
  }

  async actualizar(dto: ActualizarMarcaDto): Promise<MarcaPublicaDto> {
    return this.modificar((marca) => {
      Object.assign(marca, dto, {
        colorPrimario: dto.colorPrimario.toUpperCase(),
        colorAcento: dto.colorAcento.toUpperCase(),
      });
    });
  }

  async actualizarOpciones(dto: ActualizarOpcionesGlobalesDto): Promise<MarcaPublicaDto> {
    return this.modificar((marca) => {
      if (dto.tituloBoleta !== undefined) marca.tituloBoleta = dto.tituloBoleta || null;
      if (dto.pieBoleta !== undefined) marca.pieBoleta = dto.pieBoleta || null;
      if (dto.bienvenidaAlumno !== undefined) marca.bienvenidaAlumno = dto.bienvenidaAlumno || null;
      if (dto.descripcionAlumno !== undefined) marca.descripcionAlumno = dto.descripcionAlumno || null;
      if (dto.avisoAlumno !== undefined) marca.avisoAlumno = dto.avisoAlumno || null;
      if (dto.contactoAlumno !== undefined) marca.contactoAlumno = dto.contactoAlumno || null;
      if (dto.privacidadAlumno !== undefined) marca.privacidadAlumno = dto.privacidadAlumno || null;
      if (dto.reglamentoAlumno !== undefined) marca.reglamentoAlumno = dto.reglamentoAlumno || null;
      if (dto.sitioAlumno !== undefined) marca.sitioAlumno = dto.sitioAlumno || null;
      marca.mensajeBienvenida = dto.mensajeBienvenida;
      marca.tamanoLogo = dto.tamanoLogo;
    });
  }
  async guardarLogo(file: Express.Multer.File): Promise<MarcaPublicaDto> {
    const nombre = `marca-logo-${randomUUID()}.webp`;
    const destino = join(uploadsPath(), nombre);
    let publicado = false;
    try {
      await validarContenidoArchivo(file);
      await fs.rename(file.path, destino);
      publicado = true;
      await fs.access(destino, constants.R_OK);
      return await this.modificar((marca) => { marca.logoUrl = `/uploads/${nombre}`; });
    } catch (error) {
      if (publicado) await fs.unlink(destino).catch(() => undefined);
      throw error;
    } finally {
      await fs.unlink(file.path).catch(() => undefined);
    }
  }

  async guardarRecurso(file: Express.Multer.File, campo: 'faviconAdministrativoUrl' | 'faviconAlumnoUrl' | 'logoAlumnoUrl' | 'fondoAlumnoUrl'): Promise<MarcaPublicaDto> {
    const esFavicon = campo.startsWith('favicon');
    let nombre = '';
    let publicado = false;
    try {
      await validarContenidoArchivo(file);
      if (esFavicon) {
        if (file.size > 512 * 1024) throw new BadRequestException('El favicon supera los 512 KiB');
        const cabecera = Buffer.alloc(24);
        const descriptor = await fs.open(file.path, 'r');
        try {
          const { bytesRead } = await descriptor.read(cabecera, 0, 24, 0);
          if (bytesRead !== 24) throw new BadRequestException('PNG incompleto');
        } finally { await descriptor.close(); }
        const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
        const ancho = cabecera.readUInt32BE(16);
        const alto = cabecera.readUInt32BE(20);
        if (!cabecera.subarray(0, 8).equals(png) || cabecera.toString('ascii', 12, 16) !== 'IHDR' ||
            ancho !== alto || ancho < 16 || ancho > 512) {
          throw new BadRequestException('El favicon debe ser PNG cuadrado de 16 a 512 píxeles');
        }
      } else if (!file.originalname.toLowerCase().endsWith('.webp')) {
        throw new BadRequestException('El logo de alumno debe optimizarse a WebP');
      }
      const prefijo = campo === 'fondoAlumnoUrl' ? 'marca-fondo-alumno' : campo === 'logoAlumnoUrl' ? 'marca-logo-alumno' :
        campo === 'faviconAlumnoUrl' ? 'marca-favicon-alumno' : 'marca-favicon-administrativo';
      nombre = `${prefijo}-${randomUUID()}.${esFavicon ? 'png' : 'webp'}`;
      const destino = join(uploadsPath(), nombre);
      await fs.rename(file.path, destino);
      publicado = true;
      await fs.access(destino, constants.R_OK);
      return await this.modificar((marca) => { marca[campo] = `/uploads/${nombre}`; });
    } catch (error) {
      if (publicado) await fs.unlink(join(uploadsPath(), nombre)).catch(() => undefined);
      throw error;
    } finally { await fs.unlink(file.path).catch(() => undefined); }
  }

  async quitarRecurso(campo: 'faviconAdministrativoUrl' | 'faviconAlumnoUrl' | 'logoAlumnoUrl' | 'fondoAlumnoUrl'): Promise<MarcaPublicaDto> {
    return this.modificar((marca) => { marca[campo] = null; });
  }

  async guardarLogoPdf(file: Express.Multer.File, logoUrl?: string) {
    try {
      const nombre = nombreLogoPdf(logoUrl ?? '');
      await validarContenidoArchivo(file);
      const imagen = await fs.open(file.path, 'r');
      let cabecera: Buffer;
      try {
        cabecera = Buffer.alloc(33);
        const { bytesRead } = await imagen.read(cabecera, 0, 33, 0);
        if (bytesRead !== 33) throw new BadRequestException('El logo PNG está incompleto');
      } finally { await imagen.close(); }
      if (cabecera.readUInt32BE(8) !== 13 || cabecera.subarray(12, 16).toString('ascii') !== 'IHDR') {
        throw new BadRequestException('La cabecera PNG no es válida');
      }
      const ancho = cabecera.readUInt32BE(16);
      const alto = cabecera.readUInt32BE(20);
      if (!ancho || !alto || ancho > 1024 || alto > 1024 || ancho * alto > 1024 * 1024) {
        throw new BadRequestException('La imagen PDF excede las dimensiones permitidas');
      }
      const destino = join(uploadsPath(), nombre);
      await this.repo.manager.transaction(async (manager) => {
        const actual = await manager.getRepository(ConfiguracionMarca).findOne({ where: { id: 1 }, lock: { mode: 'pessimistic_write' } });
        if (!actual || actual.logoUrl !== logoUrl) throw new ConflictException('El logo cambió; vuelve a cargar el archivo antes de asociar su variante PDF');
        await fs.rename(file.path, destino);
      });
      return { logoPdfUrl: '/uploads/' + nombre };
    } finally {
      await fs.unlink(file.path).catch(() => undefined);
    }
  }

  async quitarLogo(): Promise<MarcaPublicaDto> {
    return this.modificar((marca) => { marca.logoUrl = null; });
  }

  private async modificar(cambio: (marca: ConfiguracionMarca) => void): Promise<MarcaPublicaDto> {
    await this.leer();
    const publica = await this.repo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(ConfiguracionMarca);
      const marca = await repo.findOneOrFail({ where: { id: 1 }, lock: { mode: 'pessimistic_write' } });
      const anterior = marca.logoUrl;
      const recursosAnteriores = [marca.faviconAdministrativoUrl, marca.faviconAlumnoUrl, marca.logoAlumnoUrl, marca.fondoAlumnoUrl];
      cambio(marca);
      const guardada = await repo.save(marca);
      const recursosActuales = [guardada.faviconAdministrativoUrl, guardada.faviconAlumnoUrl, guardada.logoAlumnoUrl, guardada.fondoAlumnoUrl];
      for (const [indice, recurso] of recursosAnteriores.entries()) {
        if (recurso && recurso !== recursosActuales[indice]) await programarLimpieza(manager, recurso);
      }
      if (anterior && anterior !== guardada.logoUrl) {
        await programarLimpieza(manager, anterior);
        if (/^\/uploads\/marca-logo-[0-9a-f-]+\.webp$/i.test(anterior)) {
          await programarLimpieza(manager, '/uploads/' + nombreLogoPdf(anterior));
        }
      }
      return this.aPublica(guardada);
    });
    this.marcaEnMemoria = { valor: Promise.resolve(publica), vence: Date.now() + VIGENCIA_MARCA_MS };
    return publica;
  }

  private aPublica(marca: ConfiguracionMarca): MarcaPublicaDto {
    return {
      nombreInstitucion: marca.nombreInstitucion,
      nombreAdministrativo: marca.nombreAdministrativo || 'Sistema Escolar Administrativo',
      nombrePortalAlumno: marca.nombrePortalAlumno || 'Sistema Escolar Portal Alumno',
      nombreCorto: marca.nombreCorto,
      logoUrl: marca.logoUrl,
      faviconAdministrativoUrl: marca.faviconAdministrativoUrl ?? null,
      faviconAlumnoUrl: marca.faviconAlumnoUrl ?? null,
      logoAlumnoUrl: marca.logoAlumnoUrl ?? null,
      colorPrimario: marca.colorPrimario,
      colorPrimarioOscuro: this.oscurecer(marca.colorPrimario),
      colorAcento: marca.colorAcento,
      mensajeBienvenida: marca.mensajeBienvenida,
      tamanoLogo: marca.tamanoLogo,
      tituloBoleta: marca.tituloBoleta,
      pieBoleta: marca.pieBoleta,
      fondoAlumnoUrl: marca.fondoAlumnoUrl ?? null,
      bienvenidaAlumno: marca.bienvenidaAlumno ?? null,
      descripcionAlumno: marca.descripcionAlumno ?? null,
      avisoAlumno: marca.avisoAlumno ?? null,
      contactoAlumno: marca.contactoAlumno ?? null,
      privacidadAlumno: marca.privacidadAlumno ?? null,
      reglamentoAlumno: marca.reglamentoAlumno ?? null,
      sitioAlumno: marca.sitioAlumno ?? null,
      actualizadoEn: marca.actualizadoEn,
    };
  }

  private oscurecer(color: string): string {
    // Se conserva la pareja histórica exacta; para cualquier otro color se aplica el factor acordado.
    if (color.toUpperCase() === '#14343B') return '#0E262B';
    const canales = [1, 3, 5].map((inicio) => Math.round(parseInt(color.slice(inicio, inicio + 2), 16) * 0.72));
    return `#${canales.map((canal) => canal.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
  }
}
