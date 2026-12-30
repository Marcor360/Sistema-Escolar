import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, In, LessThan } from 'typeorm';
import { randomBytes, randomUUID } from 'crypto';
import { hashPasswordNueva } from '../common/password-bcrypt';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CrearAlumnoDto } from '../alumnos/alumnos.dto';
import { CrearDocenteDto } from '../docentes/docentes.dto';
import { CrearUsuarioDto } from '../usuarios/usuarios.dto';
import { ScopeService } from '../planteles/scope.service';
import { JwtUser } from '../common/current-user.decorator';
import { Alumno, Docente, Usuario, UsuarioPlantel, Plantel, Grupo, CicloEscolar, Inscripcion, BitacoraAcademica, Rol, ImportacionPreview, ImportacionFila } from '../entities';
import { exigirGrupoConfigurable } from '../common/contexto-academico';
import { esConflictoTransaccional, esConflictoUnico } from '../academico/conflictos';
import { leerArchivo } from './lectura';
import { TipoImportacion } from './importaciones.dto';
import { proveedorCorreoPredeterminado } from '../common/proveedor-correo';
import { COLUMNAS_ACADEMICAS, evaluarCargaAcademica, guardarCargaAcademica } from './carga-academica';
import { PreviewCifrado } from './preview-cifrado';
import { CargosService } from '../finanzas/cargos.service';
import { cargaDe, COLUMNAS_LOTE, esCargaLote, TipoLote } from './cargas-lote';
import { opcionesDePlantilla, quitarDescripciones } from './listas-plantilla';
import type { TipoPlantilla } from './plantillas';
type Fila = Record<string,string>;
interface Catalogos {
  permitidos: Set<number> | null; planteles: Map<number,Plantel>; grupos: Map<number,Grupo>; alumnos: Map<string,Alumno>;
  emails: Set<string>; curps: Set<string>; identificadores: Set<string>; inscripciones: Set<string>; previas: Map<string,Inscripcion>; roles: Map<string,Rol>;
}
const trozos = <T>(filas: T[]) => Array.from({ length: Math.ceil(filas.length / 100) }, (_, i) => filas.slice(i*100,(i+1)*100));
export const CABECERAS: Record<TipoImportacion, string[]> = {
  ...COLUMNAS_ACADEMICAS,
  ...COLUMNAS_LOTE,
  ALUMNOS: ['correoInstitucional', 'correoPersonal', 'correoProveedor', 'nombre', 'segundoNombre', 'apellidoPaterno', 'apellidoMaterno', 'matricula', 'plantelId', 'curp', 'fechaNacimiento', 'telefono', 'tutorNombre', 'tutorTelefono', 'direccion', 'email'],
  DOCENTES: ['email', 'nombre', 'segundoNombre', 'apellidoPaterno', 'apellidoMaterno', 'numEmpleado', 'plantelIds', 'cedulaProfesional', 'cedulaPendiente', 'especialidad', 'telefono', 'correoProveedor'],
  PERSONAL: ['email', 'nombre', 'segundoNombre', 'apellidoPaterno', 'apellidoMaterno', 'roles', 'plantelIds', 'telefono', 'correoProveedor'],
  INSCRIPCIONES: ['matricula', 'grupoId'],
  CALIFICACIONES: ['grupoMateriaId', 'parcial', 'alumnoId', 'matricula', 'grado', 'calificacion', 'observaciones'],
};
@Injectable()
export class ImportacionesService {
  private readonly cifrado: PreviewCifrado;
  constructor(private readonly ds: DataSource, private readonly scope: ScopeService, config: ConfigService, private readonly cargos: CargosService) { this.cifrado = new PreviewCifrado(config.getOrThrow<string>('JWT_SECRET')); }
  private autorizar(tipo: TipoImportacion, user: JwtUser) {
    if (esCargaLote(tipo)) {
      if (user.roles.includes('SUPERADMIN') || user.roles.includes(cargaDe(tipo).rol)) return;
      throw new ForbiddenException('No tienes permiso para importar este tipo de registros');
    }
    if (tipo === 'MATERIAS' || tipo === 'GRUPOS') {
      if (user.roles.some(r=>['ADMINISTRATIVO','SUPERADMIN'].includes(r))) return;
      throw new ForbiddenException('La carga académica requiere Administrativo o Superadmin');
    }
    if (tipo === 'CALIFICACIONES') throw new BadRequestException('Utiliza la importación desde Calificaciones');
    if (user.roles.includes('SUPERADMIN')) return;
    if (tipo === 'ALUMNOS' && user.roles.includes('FINANZAS')) return;
    if (tipo !== 'ALUMNOS' && tipo !== 'PERSONAL' && user.roles.includes('ADMINISTRATIVO')) return;
    throw new ForbiddenException('No tienes permiso para importar este tipo de registros');
  }
  validarTipo(tipo: TipoImportacion, user: JwtUser) { this.autorizar(tipo, user); }
  async opcionesPlantilla(tipo: TipoPlantilla, user: JwtUser) {
    this.autorizar(tipo, user);
    return opcionesDePlantilla(tipo, this.ds.manager, user, await this.scope.resolverFiltro(user), this.cargos);
  }
  private preparar(tipo: TipoImportacion, fila: Fila) {
    if (Object.keys(fila).some((k) => !CABECERAS[tipo].includes(k))) throw new BadRequestException('Hay columnas no admitidas; descarga la plantilla');
    const datos: Record<string, unknown> = Object.fromEntries(Object.entries(fila).filter(([, v]) => v !== ''));
    if (tipo === 'ALUMNOS') {
      const nuevo = (fila.correoInstitucional ?? '').trim().toLowerCase();
      const anterior = (fila.email ?? '').trim().toLowerCase();
      if (nuevo && anterior && nuevo !== anterior) throw new BadRequestException('correoInstitucional y email no coinciden');
      datos.email = nuevo || anterior;
      delete datos.correoInstitucional;
      if (datos.correoPersonal === undefined) delete datos.correoPersonal;
    }
    if (tipo === 'ALUMNOS' || tipo === 'DOCENTES' || tipo === 'PERSONAL') {
      const elegido = String(datos.correoProveedor ?? '').trim();
      if (elegido === 'Microsoft 365') datos.correoProveedor = 'MICROSOFT365';
      else if (elegido === 'GoDaddy') datos.correoProveedor = 'GODADDY';
      else if (tipo === 'ALUMNOS' && !elegido) {
        throw new BadRequestException('Selecciona correoProveedor: Microsoft 365 o GoDaddy');
      }
    }
    if (tipo === 'PERSONAL') datos.password = randomBytes(24).toString('base64url');
    if (tipo === 'DOCENTES' && datos.cedulaPendiente !== undefined) {
      const valor = String(datos.cedulaPendiente).trim().toLowerCase();
      if (!['true', 'false'].includes(valor)) throw new BadRequestException('cedulaPendiente debe ser true o false');
      datos.cedulaPendiente = valor === 'true';
    }
    if (tipo === 'PERSONAL') datos.roles = String(datos.roles ?? '').split(';').filter(Boolean);
    if (tipo === 'DOCENTES' || tipo === 'PERSONAL') datos.plantelIds = String(datos.plantelIds ?? '').split(';').filter(Boolean).map(Number);
    return datos;
  }
  private async catalogos(manager: EntityManager, tipo: TipoImportacion, filas: Fila[], user: JwtUser, bloquear: boolean): Promise<Catalogos> {
    const scope = await this.scope.resolverFiltro(user);
    const c: Catalogos = { permitidos: scope === null ? null : new Set(scope), planteles: new Map(), grupos: new Map(), alumnos: new Map(), emails: new Set(), curps: new Set(), identificadores: new Set(), inscripciones: new Set(), previas: new Map(), roles: new Map() };
    const numericos = (valores: string[]) => [...new Set(valores.map(Number).filter((n) => Number.isSafeInteger(n) && n > 0))];
    const lock = bloquear ? { lock: { mode: 'pessimistic_write' as const } } : {};
    if (tipo === 'INSCRIPCIONES') {
      const ids = numericos(filas.map((f) => f.grupoId));
      let grupos = ids.length ? await manager.getRepository(Grupo).find({ where: { id: In(ids) }, order: { id: 'ASC' } }) : [];
      if (bloquear && grupos.length) {
        const ciclos = await manager.getRepository(CicloEscolar).find({ where: { id: In([...new Set(grupos.map((g) => g.cicloId))]) }, order: { id: 'ASC' }, ...lock });
        const planteles = await manager.getRepository(Plantel).find({ where: { id: In([...new Set(grupos.map((g) => g.plantelId))]) }, order: { id: 'ASC' }, ...lock });
        grupos = await manager.getRepository(Grupo).find({ where: { id: In(ids) }, order: { id: 'ASC' }, ...lock });
        for (const g of grupos) { const ciclo = ciclos.find((x) => x.id === g.cicloId), plantel = planteles.find((x) => x.id === g.plantelId); if (!ciclo || !plantel) throw new ConflictException('El contexto académico cambió'); g.ciclo = ciclo; g.plantel = plantel; }
      }
      c.grupos = new Map(grupos.map((g) => [g.id,g]));
      const matriculas = [...new Set(filas.map((f) => (f.matricula ?? '').toUpperCase()))];
      const alumnos = matriculas.length ? await manager.getRepository(Alumno).find({ where: { matricula: In(matriculas) }, order: { id: 'ASC' }, ...lock }) : [];
      c.alumnos = new Map(alumnos.map((a) => [a.matricula.toUpperCase(),a]));
      const alumnoIds = alumnos.map((a) => a.id);
      if (alumnoIds.length) {
        const activas = await manager.getRepository(Inscripcion).createQueryBuilder('i').innerJoin('i.grupo','g').select('i.alumno_id','alumno').addSelect('g.ciclo_id','ciclo').where('i.alumno_id IN (:...ids) AND i.estatus = :estado',{ ids: alumnoIds, estado: 'ACTIVA' }).getRawMany<{ alumno: number; ciclo: number }>();
        c.inscripciones = new Set(activas.map((i) => `${i.alumno}:${i.ciclo}`));
        if (ids.length) { const previas = await manager.getRepository(Inscripcion).find({ where: { alumnoId: In(alumnoIds), grupoId: In(ids) }, select: { id: true, alumnoId: true, grupoId: true, estatus: true }, loadEagerRelations: false }); c.previas = new Map(previas.map((i) => [`${i.alumnoId}:${i.grupoId}`,i])); }
      }
    } else {
      const ids = numericos(filas.flatMap((f) => tipo === 'ALUMNOS' ? [f.plantelId] : (f.plantelIds ?? '').split(';')));
      if (ids.length) c.planteles = new Map((await manager.getRepository(Plantel).find({ where: { id: In(ids) }, order: { id: 'ASC' }, ...lock })).map((p) => [p.id,p]));
      const emails = [...new Set(filas.map((f) => (tipo === 'ALUMNOS' ? (f.correoInstitucional || f.email) : f.email) ?? '').map((e) => e.trim().toLowerCase()).filter(Boolean))];
      if (emails.length) c.emails = new Set((await manager.getRepository(Usuario).find({ where: { email: In(emails) }, select: { email: true }, loadEagerRelations: false, withDeleted: true })).map((u) => u.email?.toLowerCase()).filter((email): email is string => !!email));
      if (tipo === 'ALUMNOS') {
        const curps = filas.map(f => f.curp?.trim().toUpperCase()).filter((c): c is string => !!c);
        if (curps.length) c.curps = new Set((await manager.getRepository(Alumno).find({ where: { curp: In(curps) }, select: { curp: true }, loadEagerRelations: false, withDeleted: true })).map(a => a.curp!.trim().toUpperCase()).filter(Boolean));
      }
      const identificadores = [...new Set(filas.map((f) => (tipo === 'ALUMNOS' ? f.matricula : f.numEmpleado) ?? '').map((s) => s.toUpperCase()))];
      if (tipo === 'ALUMNOS' && identificadores.length) c.identificadores = new Set((await manager.getRepository(Alumno).find({ where: { matricula: In(identificadores) }, select: { matricula: true }, loadEagerRelations: false, withDeleted: true })).map((a) => a.matricula.toUpperCase()));
      if (tipo === 'DOCENTES' && identificadores.length) c.identificadores = new Set((await manager.getRepository(Docente).find({ where: { numEmpleado: In(identificadores) }, select: { numEmpleado: true }, loadEagerRelations: false, withDeleted: true })).map((a) => a.numEmpleado.toUpperCase()));
      c.roles = new Map((await manager.getRepository(Rol).find()).map((r) => [r.clave,r]));
    }
    return c;
  }
  private async validarFila(tipo: TipoImportacion, fila: Fila, c: Catalogos, vistos: Set<string>) {
    const datos = this.preparar(tipo, fila);
    if (tipo === 'INSCRIPCIONES') {
      const grupoId = Number(datos.grupoId), matricula = String(datos.matricula ?? '').toUpperCase();
      if (!Number.isSafeInteger(grupoId) || grupoId < 1 || !matricula || matricula.length > 20) throw new BadRequestException('Se requiere grupoId y matrícula válidos');
      const grupo = c.grupos.get(grupoId); if (!grupo) throw new NotFoundException('Grupo inexistente');
      if (c.permitidos !== null && !c.permitidos.has(grupo.plantelId)) throw new ForbiddenException('El plantel solicitado está fuera de tu alcance');
      exigirGrupoConfigurable(grupo);
      const alumno = c.alumnos.get(matricula);
      if (!alumno || alumno.estatus !== 'ACTIVO' || !alumno.usuario.activo || alumno.plantelId !== grupo.plantelId) throw new ConflictException('Alumno inexistente, inactivo o fuera del plantel');
      const clave = `${alumno.id}:${grupo.cicloId}`; if (vistos.has(clave)) throw new ConflictException('Inscripción duplicada en el archivo para el mismo ciclo'); vistos.add(clave);
      if (c.inscripciones.has(clave)) throw new ConflictException('Ya existe inscripción activa para ese ciclo');
      return { clase: 'INSCRIPCION', tipo, grupo, alumno } as const;
    }
    const instancia = tipo === 'ALUMNOS' ? plainToInstance(CrearAlumnoDto, datos) : tipo === 'DOCENTES' ? plainToInstance(CrearDocenteDto, datos) : plainToInstance(CrearUsuarioDto, datos);
    const errores = await validate(instancia, { whitelist: true, forbidNonWhitelisted: true });
    if (errores.length) throw new BadRequestException(`Campos inválidos: ${errores.map((e) => e.property).join(', ')}`);
    const ids = tipo === 'ALUMNOS' ? [(instancia as CrearAlumnoDto).plantelId] : (instancia as CrearDocenteDto | CrearUsuarioDto).plantelIds ?? [];
    if (!ids.length) throw new BadRequestException('Selecciona al menos un plantel');
    for (const id of ids) { if (c.permitidos !== null && !c.permitidos.has(id)) throw new ForbiddenException('El plantel solicitado está fuera de tu alcance'); if (!c.planteles.get(id)?.activo) throw new ConflictException('Plantel inactivo o inexistente'); }
    if (tipo === 'PERSONAL' && (instancia as CrearUsuarioDto).roles.some((r) => !['ADMINISTRATIVO', 'FINANZAS'].includes(r))) throw new BadRequestException('La importación de personal admite Administrativo y Finanzas');
    if (tipo === 'ALUMNOS') {
      const curp = (instancia as CrearAlumnoDto).curp;
      if (c.curps.has(curp)) throw new ConflictException('Ya registrado: CURP');
      if (vistos.has(`CURP:${curp}`)) throw new ConflictException('Repetido en archivo: CURP');
    }
    const email = instancia.email.toLowerCase();
    if (tipo === 'ALUMNOS' && c.emails.has(email)) throw new ConflictException('Ya registrado: correo institucional');
    if (tipo === 'ALUMNOS' && vistos.has(`EMAIL:${email}`)) throw new ConflictException('Repetido en archivo: correo institucional');
    if (vistos.has(`EMAIL:${email}`) || c.emails.has(email)) throw new ConflictException('Correo ya registrado o duplicado en el archivo');
    if (tipo === 'ALUMNOS' || tipo === 'DOCENTES') {
      const id = (tipo === 'ALUMNOS' ? (instancia as CrearAlumnoDto).matricula : (instancia as CrearDocenteDto).numEmpleado).toUpperCase();
      if (tipo === 'ALUMNOS' && c.identificadores.has(id)) throw new ConflictException('Ya registrado: matrícula');
      if (tipo === 'ALUMNOS' && vistos.has(`${tipo}:${id}`)) throw new ConflictException('Repetido en archivo: matrícula');
      if (vistos.has(`${tipo}:${id}`) || c.identificadores.has(id)) throw new ConflictException('Identificador ya registrado o duplicado en el archivo');
      vistos.add(`${tipo}:${id}`);
    }
    if (tipo === 'ALUMNOS') vistos.add(`CURP:${(instancia as CrearAlumnoDto).curp}`);
    vistos.add(`EMAIL:${email}`);
    return { clase: 'CUENTA', tipo, instancia, ids } as const;
  }
  private async evaluarAlumnos(filas: Fila[], c: Catalogos) {
    const vistos = new Set<string>();
    const validas: Awaited<ReturnType<ImportacionesService['validarFila']>>[] = [];
    const errores: { fila: number; mensaje: string }[] = [];
    const duplicados: { fila: number; mensaje: string }[] = [];
    for (let i = 0; i < filas.length; i++) {
      try {
        validas.push(await this.validarFila('ALUMNOS', filas[i], c, vistos));
      } catch (e) {
        if (!(e instanceof BadRequestException || e instanceof ConflictException
          || e instanceof ForbiddenException || e instanceof NotFoundException)) throw e;
        const mensaje = e.message;
        const resultado = { fila: i + 2, mensaje };
        if (e instanceof ConflictException && /^(Ya registrado|Repetido en archivo):/.test(mensaje)) {
          duplicados.push(resultado);
        } else {
          errores.push(resultado);
        }
      }
    }
    return { validas, errores, duplicados };
  }

  private aad(p: ImportacionPreview, posicion: number) { return `${p.id}:${p.actorId}:${p.tipo}:${posicion}`; }
  async preview(tipo: TipoImportacion, buffer: Buffer, nombre: string, user: JwtUser) {
    this.autorizar(tipo, user);
    const filas = quitarDescripciones(tipo, await leerArchivo(buffer, nombre));
    const errores: { fila: number; mensaje: string }[] = [];
    let duplicados: { fila: number; mensaje: string }[] = [];
    let validos = 0;
    const permitidos = esCargaLote(tipo) ? await this.scope.resolverFiltro(user) : null;
    await this.ds.transaction(async (manager) => {
      if (esCargaLote(tipo)) {
        const resultado = await cargaDe(tipo).evaluar({ manager, filas, user, permitidos, bloquear: false, cargos: this.cargos });
        errores.push(...resultado.errores); duplicados = resultado.duplicados; validos = resultado.validas.length;
        return;
      }
      if (tipo === 'MATERIAS' || tipo === 'GRUPOS') {
        const resultado = await evaluarCargaAcademica(manager,tipo,filas,user,this.scope,false);
        errores.push(...resultado.errores); duplicados=resultado.duplicados; validos=resultado.validas.length;
        return;
      }
      const c = await this.catalogos(manager, tipo, filas, user, false);
      if (tipo === 'ALUMNOS') {
        const resultado = await this.evaluarAlumnos(filas, c);
        errores.push(...resultado.errores);
        duplicados = resultado.duplicados;
        validos = resultado.validas.length;
      } else {
        const vistos = new Set<string>();
        for (let i = 0; i < filas.length; i++) {
          try { await this.validarFila(tipo, filas[i], c, vistos); }
          catch (e) {
            errores.push({ fila: i + 2, mensaje: e instanceof BadRequestException || e instanceof ConflictException ||
              e instanceof ForbiddenException || e instanceof NotFoundException ? e.message : 'No fue posible validar la fila' });
          }
        }
        validos = filas.length - errores.length;
      }
    });
    let previewId: string | null = null;
    if ((!errores.length && validos > 0 && tipo !== 'ALUMNOS') || (tipo === 'ALUMNOS' && (validos > 0 || errores.length > 0))) {
      const p = this.ds.getRepository(ImportacionPreview).create({
        id: randomUUID(), actorId: user.sub, tipo, expira: new Date(Date.now() + 15 * 60000),
      });
      const cifradas = filas.map((fila, posicion) => ({
        previewId: p.id, posicion, contenido: this.cifrado.cifrar(fila, this.aad(p, posicion)),
      }));
      if (cifradas.some((f) => f.contenido.length > 8000)) throw new BadRequestException('Una fila excede el límite de previsualización');
      await this.ds.transaction(async (manager) => {
        await manager.getRepository(Usuario).findOne({ where: { id: user.sub }, lock: { mode: 'pessimistic_write' }, loadEagerRelations: false });
        const repo = manager.getRepository(ImportacionPreview);
        await repo.delete({ expira: LessThan(new Date()) });
        if (await repo.count() >= 100 || await repo.countBy({ actorId: user.sub }) >= 5) {
          throw new BadRequestException('Confirma tus previsualizaciones pendientes o espera su expiración de 15 minutos');
        }
        await repo.insert(p);
        for (const lote of trozos(cifradas)) await manager.getRepository(ImportacionFila).insert(lote);
      });
      previewId = p.id;
    }
    return {
      previewId, registros: filas.length, validos, duplicados, errores,
      identificadores: filas.map((f, i) => ({ fila: i + 2, identificador: f.materiaClave ?? f.matricula ?? f.numEmpleado ?? f.correoInstitucional ?? f.email ?? f.clave ?? f.nombre ?? '' })),
      regla: tipo === 'ALUMNOS'
        ? 'Solo se incorporarán alumnos nuevos y válidos. Los existentes se omiten y las filas con errores pueden descargarse para corregirse. Revisa y confirma para importar.'
        : esCargaLote(tipo) ? cargaDe(tipo).regla
        : tipo === 'MATERIAS' || tipo === 'GRUPOS' ? 'Los duplicados se omiten sin modificar datos. Corrige todos los errores antes de confirmar. La carga es atómica y no genera inscripciones ni cargos.' : 'Confirmación atómica; el lote se revierte si alguna fila es inválida.',
    };
  }

  /** Solo el actor del preview puede recuperar sus filas inválidas antes de confirmar. */
  async plantillaCorrecciones(previewId: string, user: JwtUser) {
    const p = await this.ds.getRepository(ImportacionPreview).findOneBy({ id: previewId });
    this.comprobar(p, user);
    if (p.tipo !== 'ALUMNOS') throw new BadRequestException('Las correcciones descargables son para alumnos');
    const filas = await this.ds.getRepository(ImportacionFila).find({ where: { previewId }, order: { posicion: 'ASC' } });
    const originales = filas.map((f) => this.cifrado.descifrar(f.contenido, this.aad(p, f.posicion)));
    const { errores } = await this.ds.transaction(async (manager) => {
      const c = await this.catalogos(manager, 'ALUMNOS', originales, user, false);
      return this.evaluarAlumnos(originales, c);
    });
    if (!errores.length) throw new BadRequestException('No hay filas por corregir');
    const { crearPlantillaImportacion, COLUMNAS_PLANTILLA } = await import('./plantillas');
    const libro = crearPlantillaImportacion('ALUMNOS', await this.opcionesPlantilla('ALUMNOS', user));
    const hoja = libro.getWorksheet('ALUMNOS')!;
    for (const error of errores) {
      const fila = originales[error.fila - 2];
      const valores = COLUMNAS_PLANTILLA.ALUMNOS.map((campo) =>
        campo === 'correoInstitucional' ? (fila.correoInstitucional || fila.email || '') : (fila[campo] || ''));
      hoja.addRow(valores);
    }
    const incidencias = libro.addWorksheet('Errores');
    incidencias.columns = [{ header: 'Fila original', width: 20 }, { header: 'Motivo', width: 90 }];
    for (const error of errores) incidencias.addRow([error.fila, error.mensaje]);
    return Buffer.from(await libro.xlsx.writeBuffer());
  }

  private comprobar(p: ImportacionPreview | null, user: JwtUser): asserts p is ImportacionPreview { if (!p || p.expira < new Date() || p.actorId !== user.sub) throw new NotFoundException('Previsualización expirada, consumida o no disponible para tu sesión'); this.autorizar(p.tipo,user); }
  private async confirmarLote(tipo: TipoLote, previewId: string, filas: Fila[], user: JwtUser) {
    const carga = cargaDe(tipo), permitidos = await this.scope.resolverFiltro(user);
    try {
      return await this.ds.transaction('SERIALIZABLE', async (manager) => {
        const p = await manager.getRepository(ImportacionPreview).findOne({ where: { id: previewId }, lock: { mode: 'pessimistic_write' } });
        this.comprobar(p, user);
        const contexto = { manager, filas, user, permitidos, bloquear: true, cargos: this.cargos };
        const { validas, errores, duplicados } = await carga.evaluar(contexto);
        if (errores.length) throw new ConflictException(`Los datos cambiaron desde la previsualización. Fila ${errores[0].fila}: ${errores[0].mensaje}. No se guardó ningún registro`);
        await carga.guardar(contexto, validas);
        await manager.getRepository(ImportacionPreview).delete(p.id);
        return { insertados: validas.length, existentes: duplicados.length, rechazados: 0, total: filas.length, activacion: null };
      });
    } catch (e) {
      if (e instanceof HttpException) throw e;
      if (esConflictoUnico(e) || esConflictoTransaccional(e)) throw new ConflictException('La información cambió al mismo tiempo; genera otra previsualización. No se guardó ningún registro');
      throw e;
    }
  }
  async confirmar(previewId: string, confirmado: boolean, user: JwtUser) {
    if (!confirmado) throw new BadRequestException('Confirma explícitamente la previsualización');
    const previa = await this.ds.getRepository(ImportacionPreview).findOneBy({ id: previewId }); this.comprobar(previa,user);
    const cifradas = await this.ds.getRepository(ImportacionFila).find({ where: { previewId }, order: { posicion: 'ASC' } });
    let filas: Fila[]; try { filas = cifradas.map((f) => this.cifrado.descifrar(f.contenido,this.aad(previa,f.posicion))); } catch { throw new NotFoundException('Genera otra previsualización: clave cambiada o contenido inválido'); }
    if (!filas.length || filas.length > 500) throw new ConflictException('Previsualización inválida');
    if (esCargaLote(previa.tipo)) return this.confirmarLote(previa.tipo, previewId, filas, user);
    // Sólo se generan hashes para candidatos nuevos; no bloquear el portal por alumnos ya registrados.
    const hashes: string[] = [];
    const hashesAlumnos = new Map<string, string>();
    if (previa.tipo === 'ALUMNOS') {
      const candidatos = await this.ds.transaction(async (manager) => {
        const c = await this.catalogos(manager, 'ALUMNOS', filas, user, false);
        const resultado = await this.evaluarAlumnos(filas, c);
        return resultado.validas.filter((v) => v.clase === 'CUENTA')
          .map((v) => v.instancia.email.toLowerCase());
      });
      for (let i = 0; i < candidatos.length; i += 4) {
        const lote = candidatos.slice(i, i + 4);
        const generados = await Promise.all(lote.map(() => hashPasswordNueva(randomBytes(32).toString('base64url'))));
        lote.forEach((correo, indice) => hashesAlumnos.set(correo, generados[indice]));
      }
    } else if (!['INSCRIPCIONES','MATERIAS','GRUPOS'].includes(previa.tipo)) {
      for (let i = 0; i < filas.length; i += 4) {
        hashes.push(...await Promise.all(filas.slice(i, i + 4).map(() =>
          hashPasswordNueva(randomBytes(32).toString('base64url')),
        )));
      }
    }
    try { return await this.ds.transaction('SERIALIZABLE', async (manager) => {
      const p = await manager.getRepository(ImportacionPreview).findOne({ where: { id: previewId }, lock: { mode: 'pessimistic_write' } }); this.comprobar(p,user);
      if (p.tipo === 'MATERIAS' || p.tipo === 'GRUPOS') {
        const resultado = await guardarCargaAcademica(manager,p.tipo,filas,user,this.scope);
        await manager.getRepository(ImportacionPreview).delete(p.id);
        return resultado;
      }
      const c = await this.catalogos(manager,p.tipo,filas,user,true), vistos = new Set<string>();
      const evaluacion = p.tipo === 'ALUMNOS' ? await this.evaluarAlumnos(filas, c) : null;
      const validas = evaluacion ? evaluacion.validas : [];
      if (!evaluacion) for (const fila of filas) validas.push(await this.validarFila(p.tipo, fila, c, vistos));
      const auditoria: { usuarioId: number; plantelId: number; accion: string; entidadId: number; detalle: string; fecha: Date }[] = [];
      const auditar = (entidadId: number, plantelId: number) => auditoria.push({ usuarioId: user.sub, plantelId, accion: `IMPORTAR_${p.tipo}`, entidadId, detalle: 'Alta desde archivo validado y confirmado; sin datos personales en bitácora', fecha: new Date() });
      const inscripciones = validas.filter((v) => v.clase === 'INSCRIPCION');
      if (inscripciones.length) {
        const repo = manager.getRepository(Inscripcion), reactivar: number[] = [], nuevas: { alumnoId: number; grupoId: number; estatus: 'ACTIVA' }[] = [];
        for (const v of inscripciones) { const anterior = c.previas.get(`${v.alumno.id}:${v.grupo.id}`); if (anterior) reactivar.push(anterior.id); else nuevas.push({ alumnoId: v.alumno.id, grupoId: v.grupo.id, estatus: 'ACTIVA' }); }
        for (const lote of trozos(reactivar)) await repo.update({ id: In(lote) },{ estatus: 'ACTIVA' });
        for (const lote of trozos(nuevas)) await repo.createQueryBuilder().insert().values(lote).updateEntity(false).execute();
        const finales = await repo.find({ where: { alumnoId: In(inscripciones.map((v) => v.alumno.id)), grupoId: In([...new Set(inscripciones.map((v) => v.grupo.id))]) }, select: { id: true, grupoId: true, alumnoId: true }, loadEagerRelations: false });
        const ids = new Map(finales.map((i) => [`${i.alumnoId}:${i.grupoId}`,i.id]));
        for (const v of inscripciones) { const id = ids.get(`${v.alumno.id}:${v.grupo.id}`); if (!id) throw new ConflictException('Inscripción no confirmada'); auditar(id,v.grupo.plantelId); }
      } else {
        const cuentas = validas.filter((v) => v.clase === 'CUENTA');
        const repo = manager.getRepository(Usuario);
        const nuevos = await repo.save(cuentas.map((v,i) => {
          const d = v.instancia, claves = p.tipo === 'ALUMNOS' ? ['ALUMNO'] : p.tipo === 'DOCENTES' ? ['MAESTRO'] : (d as CrearUsuarioDto).roles;
          const roles = [...new Set(claves)].map((clave) => { const rol = c.roles.get(clave); if (!rol) throw new ConflictException('Rol inexistente'); return rol; });
          const passwordHash = p.tipo === 'ALUMNOS' ? hashesAlumnos.get(d.email.toLowerCase()) : hashes[i];
          if (!passwordHash) throw new ConflictException('El estado de las cuentas cambió; vuelve a previsualizar el archivo');
          return repo.create({ email: d.email, correoPersonal: p.tipo === 'ALUMNOS' ? (d as CrearAlumnoDto).correoPersonal ?? null : null, correoProveedor: d.correoProveedor ?? proveedorCorreoPredeterminado(claves), nombre: d.nombre, segundoNombre: d.segundoNombre ?? null, apellidoPaterno: d.apellidoPaterno, apellidoMaterno: d.apellidoMaterno ?? null, telefono: d.telefono ?? null, passwordHash, passwordChangeRequired: true, activacionPendiente: p.tipo === 'ALUMNOS', roles });
        }),{ chunk: 50 });
        const usuarios = new Map(nuevos.map((u) => [u.email,u.id]));
        if (p.tipo === 'ALUMNOS') {
          const alumnos = cuentas.map((v) => { const d = v.instancia as CrearAlumnoDto; return { usuarioId: usuarios.get(d.email)!, plantelId: d.plantelId, matricula: d.matricula, curp: d.curp, fechaNacimiento: d.fechaNacimiento ?? null, tutorNombre: d.tutorNombre ?? null, tutorTelefono: d.tutorTelefono ?? null, direccion: d.direccion ?? null }; });
          const repo = manager.getRepository(Alumno); for (const lote of trozos(alumnos)) await repo.createQueryBuilder().insert().values(lote).updateEntity(false).execute();
          const guardados = await repo.find({ where: { usuarioId: In(nuevos.map((u) => u.id)) }, select: { id: true, plantelId: true }, loadEagerRelations: false }); guardados.forEach((a) => auditar(a.id,a.plantelId));
        } else {
          if (p.tipo === 'DOCENTES') {
            const docentes = cuentas.map((v) => { const d = v.instancia as CrearDocenteDto; return { usuarioId: usuarios.get(d.email)!, numEmpleado: d.numEmpleado, cedulaProfesional: d.cedulaPendiente ? null : d.cedulaProfesional ?? null, especialidad: d.especialidad ?? null }; });
            const repo = manager.getRepository(Docente); for (const lote of trozos(docentes)) await repo.createQueryBuilder().insert().values(lote).updateEntity(false).execute();
            const guardados = await repo.find({ where: { usuarioId: In(nuevos.map((u) => u.id)) }, select: { id: true, usuarioId: true }, loadEagerRelations: false }); const planteles = new Map(cuentas.map((v) => [usuarios.get(v.instancia.email)!,v.ids[0]])); guardados.forEach((d) => auditar(d.id,planteles.get(d.usuarioId)!));
          } else cuentas.forEach((v) => auditar(usuarios.get(v.instancia.email)!,v.ids[0]));
          const asignaciones = cuentas.flatMap((v) => [...new Set(v.ids)].map((plantelId) => ({ usuarioId: usuarios.get(v.instancia.email)!, plantelId, activo: true })));
          for (const lote of trozos(asignaciones)) await manager.getRepository(UsuarioPlantel).insert(lote);
        }
      }
      if (auditoria.length !== validas.length) throw new ConflictException('El lote no está completo');
      for (const lote of trozos(auditoria)) await manager.getRepository(BitacoraAcademica).insert(lote);
      await manager.getRepository(ImportacionPreview).delete(p.id);
      return { insertados: validas.length, existentes: evaluacion?.duplicados.length ?? 0,
        rechazados: evaluacion?.errores.length ?? 0, total: filas.length,
        activacion: p.tipo === 'INSCRIPCIONES' ? null : p.tipo === 'ALUMNOS' ? 'Cuenta pendiente de activación. El alumno solicitará un código privado por correo institucional y establecerá su propia contraseña.' : 'Establecer contraseña mediante recuperación por correo o reinicio temporal autorizado en la cuenta.' };
    }); } catch (e) { if (e instanceof BadRequestException || e instanceof ForbiddenException || e instanceof ConflictException || e instanceof NotFoundException) throw e; throw new ConflictException('La importación no se aplicó; revisa duplicados o cambios concurrentes y genera otra previsualización'); }
  }
}
