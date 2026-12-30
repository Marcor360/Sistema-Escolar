import { ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { readFile } from 'fs/promises';
import { basename, join } from 'path';
import { DataSource, EntityManager, In } from 'typeorm';
import { rvoeDeGrupo } from '../catalogos-academicos/rvoe-vigente';
import { inscripcionVigente } from '../common/contexto-academico';
import { JwtUser } from '../common/current-user.decorator';
import { uploadsPath } from '../common/uploads-path';
import { ConfiguracionService, nombreLogoPdf } from '../configuracion/configuracion.service';
import { Alumno, BitacoraAcademica, DocumentoEmitido, GrupoMateria, Inscripcion } from '../entities';
import { ScopeService } from '../planteles/scope.service';
import { historialEgreso, materiaCursada } from '../titulacion/historial-egreso';
import { Contenido, ContenidoConstancia, ContenidoKardex, datosVerificacion, filasKardex, folio, resumenKardex } from './contenido-documento';
import { documentoPdf } from './documento-pdf';
import { EmitirDocumentoDto } from './documentos.dto';

@Injectable()
export class DocumentosService {
  constructor(
    private readonly ds: DataSource,
    private readonly scope: ScopeService,
    private readonly marca: ConfiguracionService,
    private readonly config: ConfigService,
  ) {}

  async listar(alumnoId: number, user: JwtUser) {
    const alumno = await this.alumnoGestionable(this.ds.manager, alumnoId, user);
    return this.consultar(alumno.id);
  }

  async listarPropios(user: JwtUser) {
    const alumno = await this.ds.getRepository(Alumno).findOneBy({ usuarioId: user.sub });
    return alumno ? this.consultar(alumno.id) : [];
  }

  async emitir(dto: EmitirDocumentoDto, user: JwtUser) {
    this.urlVerificacion(); // Sin página de verificación, el QR no serviría.
    const { nombreInstitucion } = await this.marca.obtener();
    return this.ds.transaction(async (manager) => {
      const alumno = await this.alumnoGestionable(manager, dto.alumnoId, user);
      const contenido = dto.tipo === 'CONSTANCIA'
        ? await this.contenidoConstancia(manager, alumno, nombreInstitucion)
        : await this.contenidoKardex(manager, alumno, nombreInstitucion);
      await this.exigirPlanteles(contenido, user, manager);
      const documentos = manager.getRepository(DocumentoEmitido);
      const documento = await documentos.save(documentos.create({
        codigo: randomBytes(16).toString('hex'), tipo: dto.tipo, alumnoId: alumno.id, plantelId: alumno.plantelId,
        contenidoJson: JSON.stringify(contenido), emitidoPorId: user.sub,
      }));
      await this.registrar(manager, documento, user, 'DOCUMENTO_EMITIDO');
      return this.proyectar(documento);
    });
  }

  async cancelar(id: number, motivo: string, user: JwtUser) {
    return this.ds.transaction(async (manager) => {
      const documentos = manager.getRepository(DocumentoEmitido);
      const documento = await documentos.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!documento) throw new NotFoundException('Documento no encontrado');
      await this.scope.validarGestion(user, documento.plantelId, manager);
      if (documento.canceladoEn) throw new ConflictException('El documento ya está cancelado');
      Object.assign(documento, { canceladoEn: new Date(), canceladoPorId: user.sub, motivoCancelacion: motivo });
      await documentos.save(documento);
      await this.registrar(manager, documento, user, 'DOCUMENTO_CANCELADO');
      return this.proyectar(documento);
    });
  }

  async pdf(id: number, user: JwtUser) {
    const documento = await this.ds.getRepository(DocumentoEmitido).findOneBy({ id });
    if (!documento) throw new NotFoundException('Documento no encontrado');
    await this.scope.validarGestion(user, documento.plantelId);
    await this.exigirPlanteles(JSON.parse(documento.contenidoJson) as Contenido, user);
    return this.generar(documento);
  }

  /** El alumno solo descarga documentos propios que no estén cancelados. */
  async exigirPropio(id: number, user: JwtUser) {
    const documento = await this.ds.getRepository(DocumentoEmitido).findOneBy({ id, alumno: { usuarioId: user.sub } });
    if (!documento) throw new NotFoundException('Documento no encontrado');
    if (documento.canceladoEn) throw new ConflictException('Control Escolar canceló este documento');
    return documento;
  }

  async pdfPropio(id: number, user: JwtUser) {
    return this.generar(await this.exigirPropio(id, user));
  }

  async verificar(codigo: string) {
    const documento = /^[0-9a-f]{32}$/.test(codigo) ? await this.ds.getRepository(DocumentoEmitido).findOneBy({ codigo }) : null;
    if (!documento) throw new NotFoundException('No existe un documento con este código');
    return { ...this.proyectar(documento), ...datosVerificacion(documento.tipo, JSON.parse(documento.contenidoJson) as Contenido) };
  }

  private async contenidoConstancia(manager: EntityManager, alumno: Alumno, institucion: string): Promise<ContenidoConstancia> {
    const inscripcion = await manager.getRepository(Inscripcion).findOne({
      where: { ...inscripcionVigente, alumnoId: alumno.id, grupo: { ...inscripcionVigente.grupo, tipo: 'REGULAR' } },
      relations: { grupo: { carrera: true, nivel: true, periodoAcademico: true } },
      order: { id: 'DESC' },
    });
    if (!inscripcion) throw new ConflictException('El alumno no tiene una inscripción activa en el ciclo vigente');
    const { grupo } = inscripcion;
    return {
      ...this.titular(alumno, institucion), planteles: [grupo.plantelId], plantel: grupo.plantel.nombre, plan: grupo.carrera?.nombre ?? null, rvoe: await rvoeDeGrupo(manager, grupo),
      nivel: grupo.nivel?.nombre ?? null, periodo: grupo.periodoAcademico?.nombre ?? grupo.grado, grupo: grupo.nombre,
      ciclo: grupo.ciclo.nombre, fechaInicio: grupo.ciclo.fechaInicio, fechaFin: grupo.ciclo.fechaFin,
    };
  }

  private async contenidoKardex(manager: EntityManager, alumno: Alumno, institucion: string): Promise<ContenidoKardex> {
    // El plan es el de la inscripción regular más reciente; un kárdex no mezcla planes.
    const ultima = await manager.getRepository(Inscripcion).findOne({
      where: { alumnoId: alumno.id, grupo: { tipo: 'REGULAR' } }, relations: { grupo: { carrera: true, ciclo: true } }, order: { grupo: { ciclo: { fechaInicio: 'DESC' } }, id: 'DESC' },
    });
    if (!ultima) throw new ConflictException('El alumno no tiene inscripciones regulares');
    const { materias } = await historialEgreso(manager, alumno.id);
    const clases = await manager.getRepository(GrupoMateria).find({
      select: { id: true, grupo: { id: true, tipo: true, plantelId: true, ciclo: { id: true, fechaInicio: true } } },
      relations: { grupo: { ciclo: true } }, loadEagerRelations: false,
      where: { id: In(materias.map((m) => m.claseId)) },
    });
    const { filas, planteles } = filasKardex(materias.filter(materiaCursada), ultima.grupo.carreraId, new Map(clases.map(({ id, grupo }) =>
      [id, { plantelId: grupo.plantelId, fechaInicio: grupo.ciclo.fechaInicio, especial: grupo.tipo === 'ESPECIAL' }])));
    if (!filas.length) throw new ConflictException('El alumno todavía no tiene calificaciones definitivas con evaluación cerrada');
    return {
      ...this.titular(alumno, institucion), plan: ultima.grupo.carrera?.nombre ?? null, rvoe: await rvoeDeGrupo(manager, ultima.grupo),
      planteles, filas, ...resumenKardex(filas),
    };
  }

  private titular(alumno: Alumno, institucion: string) {
    return { institucion, plantel: alumno.plantel.nombre, alumno: alumno.usuario.nombreCompleto, matricula: alumno.matricula };
  }

  private async alumnoGestionable(manager: EntityManager, id: number, user: JwtUser) {
    const alumno = await manager.getRepository(Alumno).findOneBy({ id });
    if (!alumno) throw new NotFoundException('Alumno no encontrado');
    await this.scope.validarGestion(user, alumno.plantelId, manager);
    return alumno;
  }

  /** Un traslado no amplía el alcance: las calificaciones de otro plantel exigen acceso a él. */
  private async exigirPlanteles({ planteles }: Contenido, user: JwtUser, manager?: EntityManager) {
    const permitidos = await this.scope.plantelesDe(user, manager);
    if (permitidos !== null && planteles.some((id) => !permitidos.includes(id))) {
      throw new ForbiddenException('El documento incluye información de otro plantel. Debe gestionarlo personal con acceso a todos los planteles del alumno');
    }
  }

  private async consultar(alumnoId: number) {
    const documentos = await this.ds.getRepository(DocumentoEmitido).find({ where: { alumnoId }, order: { id: 'DESC' } });
    return documentos.map((d) => this.proyectar(d));
  }

  private proyectar(documento: DocumentoEmitido) {
    return { id: documento.id, folio: folio(documento), tipo: documento.tipo, emitidoEn: documento.createdAt, canceladoEn: documento.canceladoEn ?? null };
  }

  private registrar(manager: EntityManager, documento: DocumentoEmitido, user: JwtUser, accion: string) {
    return manager.getRepository(BitacoraAcademica).insert({
      usuarioId: user.sub, plantelId: documento.plantelId, accion, entidadId: documento.id, fecha: new Date(),
      detalle: `folio=${folio(documento)}; alumnoId=${documento.alumnoId}${documento.motivoCancelacion ? `; motivo=${documento.motivoCancelacion}` : ''}`,
    });
  }

  private async generar(documento: DocumentoEmitido) {
    const contenido = await documentoPdf(documento, `${this.urlVerificacion()}/${documento.codigo}`, await this.logo());
    return { nombre: `${folio(documento)}.pdf`, contenido };
  }

  private urlVerificacion(): string {
    const url = this.config.get<string>('VERIFICACION_DOCUMENTOS_URL')?.trim();
    if (url) return url.replace(/\/+$/, '');
    if (this.config.get<string>('NODE_ENV') === 'production') {
      throw new ServiceUnavailableException('Falta configurar la página de verificación de documentos (VERIFICACION_DOCUMENTOS_URL)');
    }
    return 'http://localhost:5173/verificar';
  }

  private async logo(): Promise<Buffer | undefined> {
    const { logoUrl } = await this.marca.obtener();
    if (!logoUrl || !/^\/uploads\/marca-logo-[a-f0-9-]+\.(png|jpe?g|webp)$/i.test(logoUrl)) return undefined;
    try {
      return await readFile(join(uploadsPath(), logoUrl.endsWith('.webp') ? nombreLogoPdf(logoUrl) : basename(logoUrl)));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw error;
    }
  }
}
