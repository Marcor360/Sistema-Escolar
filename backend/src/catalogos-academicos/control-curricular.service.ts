import { desgloseOptativas, seguimientoDocumentalEgreso } from './seguimiento-egreso';
import { prepararIndicadores } from './preparacion-curricular';
import { resumenAvanceAlumno, EstadoMateriaAlumno } from './resumen-avance-alumno';
import { avanceIua } from './avance-iua';
import { exportacionAcademica } from './exportacion-academica';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import {
  Alumno,
  BitacoraAcademica,
  CertificacionPlan,
  CarreraPlan,
  DistribucionPlan,
  DistribucionPlanHistorial,
  RevisionCurricularAlumno,
  EgresoAlumno,
  EgresoDocumento,
  Grupo,
  GrupoMateria,
  Inscripcion,
  Materia,
  ResolucionEstudios,
  RvoeVersion,
} from '../entities';
import { ScopeService } from '../planteles/scope.service';
import { JwtUser } from '../common/current-user.decorator';
import { RvoeDto, ResolucionDto, CertificacionDto, RevisionResolucionDto, VincularRevisionDto } from './control-curricular.dto';
import { historialEgreso, materiaCursada } from '../titulacion/historial-egreso';
import { PaginacionDto } from '../common/paginacion.dto';

@Injectable()
export class ControlCurricularService {
  constructor(
    private readonly ds: DataSource,
    private readonly scope: ScopeService,
  ) {}
  async carrera(id: number, u: JwtUser) {
    const c = await this.ds.manager.findOneBy(CarreraPlan, { id });
    if (!c) throw new NotFoundException('Carrera no encontrada');
    await this.scope.validarGestion(u, c.plantelId);
    return c;
  }
  async versiones(id: number, u: JwtUser) {
    await this.carrera(id, u);
    const original = await this.ds
      .createQueryBuilder()
      .from('sep_iua_publicaciones', 'p')
      .select('p.no_rvoe', 'numero')
      .where('p.carrera_id=:id', { id })
      .getRawOne<{ numero: string }>();
    return {
      original: original?.numero ?? null,
      versiones: await this.ds.manager.find(RvoeVersion, {
        where: { carreraId: id },
        order: { desde: 'DESC' },
      }),
    };
  }
  async registrarRvoe(id: number, d: RvoeDto, u: JwtUser) {
    const c = await this.carrera(id, u);
    return this.ds.transaction(async (m) => {
      await m.findOneOrFail(CarreraPlan, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (await m.existsBy(RvoeVersion, { carreraId: id, desde: d.desde }))
        throw new ConflictException('Existe una versión en esa fecha');
      const fila = await m.save(RvoeVersion, {
        ...d,
        carreraId: id,
        usuarioId: u.sub,
        numero: d.numero.trim(),
      });
      await m.insert(BitacoraAcademica, {
        plantelId: c.plantelId,
        usuarioId: u.sub,
        accion: 'RVOE_REGISTRADO',
        entidadId: fila.id,
        detalle: d.evidencia,
        fecha: new Date(),
      });
      return fila;
    });
  }
  async certificacion(id: number, u: JwtUser) {
    await this.carrera(id, u);
    return { configuracion: await this.ds.manager.findOneBy(CertificacionPlan, { carreraId: id }) };
  }
  async guardarCertificacion(id: number, d: CertificacionDto, u: JwtUser) {
    const c = await this.carrera(id, u);
    if (u.portal === 'MOVIL') throw new ForbiddenException('Configura desde el portal administrativo');
    return this.ds.transaction(async (m) => {
      await m.findOneOrFail(CarreraPlan, { where: { id }, lock: { mode: 'pessimistic_write' } });
      const previa = await m.findOneBy(CertificacionPlan, { carreraId: id });
      if ((previa?.revision ?? 0) !== d.revision)
        throw new ConflictException('La configuración cambió; vuelve a cargarla');
      const plan = await m.findOneBy(DistribucionPlan, { carreraId: id });
      const materias = await m.findBy(Materia, { id: In(plan?.materias.map((f) => f.materiaId) ?? []) });
      const claves = new Set(materias.map((f) => f.clave));
      const recibidas = new Set(d.asignaturas.map((f) => f.clave));
      if (
        recibidas.size !== d.asignaturas.length ||
        new Set(d.asignaturas.map((f) => f.idAsignatura)).size !== d.asignaturas.length ||
        d.asignaturas.some((f) => !claves.has(f.clave)) ||
        plan?.materias
          .filter((f) => f.tipo === 'OBLIGATORIA')
          .some((f) => !recibidas.has(materias.find((m) => m.id === f.materiaId)!.clave))
      )
        throw new ConflictException(
          'Revisa las claves del plan, las materias obligatorias y los identificadores oficiales',
        );
      const fila = await m.save(CertificacionPlan, {
        ...previa,
        ...d,
        carreraId: id,
        revision: d.revision + 1,
      });
      await m.insert(BitacoraAcademica, {
        usuarioId: u.sub,
        plantelId: c.plantelId,
        accion: 'CERTIFICACION_CONFIGURADA',
        entidadId: id,
        detalle: d.evidencia,
        fecha: new Date(),
      });
      return fila;
    });
  }
  async resoluciones(id:number,q:PaginacionDto,u:JwtUser) {
    await this.carrera(id,u);
    const [datos,total]=await this.ds.manager.findAndCount(ResolucionEstudios,{where:{carreraId:id},order:{id:'DESC'},skip:(q.pagina-1)*q.porPagina,take:q.porPagina});
    return {datos:datos.map(r=>({...r,estado:'PENDIENTE_CONCILIACION'})),total,pagina:q.pagina,porPagina:q.porPagina};
  }
  async registrarResolucion(id: number, d: ResolucionDto, u: JwtUser) {
    const c = await this.carrera(id, u);
    if(u.portal==='MOVIL')throw new ForbiddenException('Registra resoluciones desde Control Escolar');
    const autoridadEmisora=d.autoridadEmisora.trim(),referenciaDocumental=d.referenciaDocumental.trim(),procedencia=d.procedencia.trim(),folio=d.folio.trim();
    if(autoridadEmisora.length<3||referenciaDocumental.length<8||procedencia.length<3||!folio)throw new ConflictException('Identifica la autoridad, el folio, los estudios de origen y la referencia documental oficial');
    if(d.fecha>new Date().toISOString().slice(0,10))throw new ConflictException('La fecha de resolución no puede estar en el futuro');
    return this.ds.transaction(async (m) => {
      const a = await m.findOne(Alumno, {
        where: { id: d.alumnoId },
        loadEagerRelations: false,
        lock: { mode: 'pessimistic_write' },
      });
      if (!a || a.plantelId !== c.plantelId)
        throw new ForbiddenException('El expediente debe pertenecer al plantel del plan');
      const plan = await m.findOneBy(DistribucionPlan, { carreraId: id });
      if (!plan?.materias.some((f) => f.materiaId === d.materiaId))
        throw new ConflictException('La materia debe pertenecer a la distribución del plan');
      const clave = { alumnoId: a.id, carreraId: id, materiaId: d.materiaId, folio: d.folio.trim() };
      const folios=await m.findBy(ResolucionEstudios,{alumnoId:a.id,carreraId:id,folio});
      if(folios.some(r=>r.fecha!==d.fecha||r.tipo!==d.tipo||r.autoridadEmisora!==autoridadEmisora||r.referenciaDocumental!==referenciaDocumental||r.procedencia!==procedencia))throw new ConflictException('El folio identifica datos diferentes o un registro histórico sin evidencia; requiere conciliación documental');
      const previa=folios.find(r=>r.materiaId===d.materiaId);
      if(previa)return previa;
      const fila = await m.save(ResolucionEstudios, {
        ...d,
        ...clave,
        procedencia, autoridadEmisora, referenciaDocumental,
        usuarioId: u.sub,
      });
      await m.insert(BitacoraAcademica, {
        plantelId: c.plantelId,
        usuarioId: u.sub,
        accion: 'RESOLUCION_ESTUDIOS',
        entidadId: fila.id,
        detalle: d.tipo + ' ' + fila.folio,
        fecha: new Date(),
      });
      return fila;
    });
  }
  async revisarResolucion(id: number, resolucionId: number, d: RevisionResolucionDto, u: JwtUser) {
    if (u.portal === 'MOVIL' || !u.roles.some(rol => ['ADMINISTRATIVO', 'DIRECTOR', 'SUPERADMIN'].includes(rol)))
      throw new ForbiddenException('La revisión documental se realiza desde Control Escolar');
    const carrera = await this.carrera(id, u);
    const evidencia = d.evidencia.trim();
    if (evidencia.length < 8) throw new ConflictException('Indica la referencia verificable de la revisión');
    return this.ds.transaction(async m => {
      const fila = await m.findOne(ResolucionEstudios, {
        where: { id: resolucionId, carreraId: id }, lock: { mode: 'pessimistic_write' }, loadEagerRelations: false,
      });
      if (!fila) throw new NotFoundException('Resolución no encontrada');
      const alumno = await m.findOne(Alumno, { where: { id: fila.alumnoId }, loadEagerRelations: false });
      if (!alumno) throw new NotFoundException('Expediente no disponible');
      await this.scope.validarGestion(u, alumno.plantelId, m);
      if (fila.usuarioId === u.sub) throw new ForbiddenException('La revisión debe realizarla otro usuario autorizado');
      if (fila.revisionNumero !== d.revision) throw new ConflictException('La revisión cambió. Vuelve a consultar la resolución');
      if (d.estado === 'VALIDADA' && (!fila.autoridadEmisora?.trim() || !fila.referenciaDocumental?.trim()))
        throw new ConflictException('El registro histórico no tiene autoridad o referencia documental; no puede validarse');
      const fecha = new Date();
      const revisionNumero = fila.revisionNumero + 1;
      await m.update(ResolucionEstudios, fila.id, {
        revisionDocumental: d.estado, revisionNumero, revisionEvidencia: evidencia,
        revisionUsuarioId: u.sub, revisionFecha: fecha,
      });
      await m.insert(BitacoraAcademica, {
        plantelId: carrera.plantelId, usuarioId: u.sub, entidadId: fila.id,
        accion: 'RESOLUCION_REVISADA', detalle: d.estado + ' · revisión ' + revisionNumero, fecha,
      });
      return { id: fila.id, revisionDocumental: d.estado, revisionNumero, estado: 'PENDIENTE_CONCILIACION' };
    });
  }
  async revisionAlumno(id: number, alumnoId: number, u: JwtUser) {
    if (u.portal === 'MOVIL') throw new ForbiddenException('Consulta administrativa');
    const carrera = await this.carrera(id, u);
    if (!await this.ds.manager.existsBy(Inscripcion, { alumnoId, grupo: { carreraId: id, plantelId: carrera.plantelId } }))
      throw new NotFoundException('El alumno no tiene historial en este plan');
    const alumno = await this.ds.manager.findOneBy(Alumno, { id: alumnoId });
    if (!alumno || alumno.plantelId !== carrera.plantelId) throw new NotFoundException('Expediente no disponible en el plantel');
    return { vinculacion: await this.ds.manager.findOneBy(RevisionCurricularAlumno, { alumnoId, carreraId: id }) };
  }
  async vincularRevision(id: number, alumnoId: number, d: VincularRevisionDto, u: JwtUser) {
    if (u.portal === 'MOVIL') throw new ForbiddenException('Operación administrativa');
    const carrera = await this.carrera(id, u);
    const evidencia = d.evidencia.trim();
    if (evidencia.length < 8) throw new ConflictException('Indica la autorización documental de la revisión');
    return this.ds.transaction(async m => {
      const alumno = await m.findOne(Alumno, { where: { id: alumnoId }, loadEagerRelations: false, lock: { mode: 'pessimistic_write' } });
      if (!alumno || alumno.plantelId !== carrera.plantelId ||
          !await m.existsBy(Inscripcion, { alumnoId, grupo: { carreraId: id, plantelId: carrera.plantelId } }))
        throw new NotFoundException('Expediente sin historial autorizado en este plan');
      const anterior = await m.findOneBy(RevisionCurricularAlumno, { alumnoId, carreraId: id });
      if (anterior) {
        if (anterior.revision === d.revision && anterior.evidencia === evidencia) return anterior;
        throw new ConflictException('El expediente ya tiene una revisión vinculada. Requiere conciliación institucional');
      }
      if (!await m.existsBy(DistribucionPlanHistorial, { carreraId: id, revision: d.revision }))
        throw new NotFoundException('No existe una copia conservada de esa revisión');
      const fila = m.create(RevisionCurricularAlumno, {
        alumnoId, carreraId: id, revision: d.revision, evidencia, usuarioId: u.sub, fecha: new Date(),
      });
      await m.insert(RevisionCurricularAlumno, fila);
      await m.insert(BitacoraAcademica, {
        plantelId: carrera.plantelId, usuarioId: u.sub, entidadId: alumnoId,
        accion: 'REVISION_CURRICULAR_VINCULADA', detalle: 'Plan ' + id + ' · revisión ' + d.revision, fecha: new Date(),
      });
      return fila;
    });
  }
  async avance(u: JwtUser) {
    if (!u.roles.includes('ALUMNO')) throw new ForbiddenException('Consulta disponible únicamente para el titular del expediente');
    const alumno = await this.ds.manager.findOneBy(Alumno, { usuarioId: u.sub });
    if (!alumno) throw new NotFoundException('Expediente no disponible');
    const [h, inscripciones, resoluciones, egreso] = await Promise.all([
      historialEgreso(this.ds.manager, alumno.id),
      this.ds.manager.findBy(Inscripcion, { alumnoId: alumno.id }),
      this.ds.manager.findBy(ResolucionEstudios, { alumnoId: alumno.id }),
      this.ds.manager.findOne(EgresoAlumno, { where: { alumnoId: alumno.id }, select: { id: true }, loadEagerRelations: false }),
    ]);
    const documentos = egreso ? await this.ds.manager.find(EgresoDocumento, {
      where: { egresoId: egreso.id }, select: { id: true, tipo: true, createdAt: true }, order: { id: 'DESC' },
    }) : [];
    const egresoDocumental = seguimientoDocumentalEgreso(!!egreso, documentos);
    const ids = [
      ...new Set(
        [...inscripciones.map((i) => i.grupo.carreraId), ...resoluciones.map((r) => r.carreraId)].filter(
          (id): id is number => id !== null,
        ),
      ),
    ];
    const planes = await this.ds.manager.find(DistribucionPlan, {
      where: { carreraId: In(ids) },
      relations: { carrera: true },
    });
    const vinculaciones = await this.ds.manager.find(RevisionCurricularAlumno, {
      where: { alumnoId: alumno.id, carreraId: In(ids) }, relations: { distribucion: true },
    });
    const vinculada = new Map(vinculaciones.map(v => [v.carreraId, v.distribucion]));
    const materias = await this.ds.manager.findBy(Materia, {
      id: In([...new Set([...planes, ...vinculada.values()].flatMap(p => p.materias.map(f => f.materiaId)))]),
    });
    const catalogo = new Map(materias.map((f) => [f.id, f]));
    const carreras = await this.ds.manager.find(CarreraPlan, { where: { id: In(ids) }, relations: { plantel: true, nivel: true }, order: { id: 'ASC' } });
    const resultados = [];
    for (const carrera of carreras) {
      const historica = vinculada.get(carrera.id);
      const plan = historica ?? planes.find((p) => p.carreraId === carrera.id);
      const oficial = await avanceIua(this.ds.manager, alumno.id, carrera.id, h);
      if (!oficial && !plan) continue;
      const distribuidas = new Map(plan?.materias.map((f) => [f.materiaId, f]));
      const evaluadas = new Set(
        h.materias
          .filter(
            (f) => f.carreraPlanId === carrera.id && materiaCursada(f) && f.publicada && f.resultado !== null,
          )
          .map((f) => f.materia),
      );
      const reconocidas = new Set(
        resoluciones.filter((r) => r.carreraId === carrera.id).map((r) => r.materiaId),
      );
      const etiquetas: Record<EstadoMateriaAlumno,string> = {
        ACREDITADA: 'Acreditada', EN_CURSO: 'En curso', NO_ACREDITADA: 'No acreditada',
        POR_CURSAR: 'Sin cursar', PENDIENTE: 'Pendiente', POR_CONCILIAR: 'Por conciliar', SIN_REGLA: 'Pendiente de criterio de acreditación',
      };
      const activas = new Set(h.materias.filter(f=>f.carreraPlanId===carrera.id&&f.estado==='ACTIVA'&&(!f.publicada||f.resultado===null||f.intento>0)).map(f=>f.materia));
      const filas: {id:number;nombre:string;estado:string;codigoEstado:EstadoMateriaAlumno}[] = oficial
        ? oficial.datos.map(f=>{
            const codigoEstado:EstadoMateriaAlumno = reconocidas.has(f.materia_id)&&f.estado!=='ACREDITADA'?'POR_CONCILIAR':f.estado==='NO_CURSADA'?'POR_CURSAR':f.estado==='PENDIENTE'&&activas.has(f.clave)?'EN_CURSO':f.estado;
            return {id:f.materia_id,nombre:f.nombre,estado:etiquetas[codigoEstado],codigoEstado};
          })
        : (plan?.materias??[]).map(f=>{
            const m=catalogo.get(f.materiaId);
            return {id:f.materiaId,nombre:m?.nombre??'Materia pendiente de identificar',codigoEstado:'SIN_REGLA' as const,estado:evaluadas.has(m?.clave??'')?'Evaluación final publicada':'Pendiente'};
          });
      const materiasPlan=filas.map(f=>{
        const d=distribuidas.get(f.id);
        return {
          id:f.id, periodo:d?.periodo??null, nombre:f.nombre, tipo:d?.tipo??null,
          creditos:historica ? d?.creditos??null : null, codigoEstado:f.codigoEstado,
          estado:reconocidas.has(f.id)&&!oficial?'Resolución registrada':f.estado,
          resolucionRegistrada:reconocidas.has(f.id),
        };
      });
      resultados.push({
        id:carrera.id,carrera:carrera.nombre,version:carrera.versionPlan,plantel:carrera.plantel.nombre,nivel:carrera.nivel.nombre,
        revisionCurricular: historica?.revision ?? null,
        revisionReferencia: plan?.revision ?? null,
        rvoeReferencia:oficial?.regla.no_rvoe??null,
        acreditadas:oficial?.acreditadas??null,
        resumen:resumenAvanceAlumno(materiasPlan,!!oficial),materias:materiasPlan,
         egresoDocumental, desglose: desgloseOptativas(materiasPlan, !!oficial),
      });
    }
    return resultados;
  }
  async exportar(plantelId: number, u: JwtUser) {
    await this.scope.validarGestion(u, plantelId);
    return this.ds.transaction('REPEATABLE READ', (m) => exportacionAcademica(m, plantelId));
  }
  async resumen(plantelId: number, u: JwtUser) {
    await this.scope.validarGestion(u, plantelId);
    const m = this.ds.manager;
    const carreras = await m.findBy(CarreraPlan, { plantelId, activo: true });
    const [distribuciones, grupos, clasesSinDocente, resoluciones, malla] = await Promise.all([
      m.findBy(DistribucionPlan, { carreraId: In(carreras.map((c) => c.id)) }),
      m.countBy(Grupo, { plantelId, activo: true }),
      m
        .getRepository(GrupoMateria)
        .createQueryBuilder('gm')
        .innerJoin('gm.grupo', 'g')
        .where('g.plantel_id=:plantelId AND g.activo=:activo AND gm.docente_id IS NULL', {
          plantelId,
          activo: true,
        })
        .getCount(),
      m.countBy(ResolucionEstudios, { carrera: { plantelId } }),
      m.createQueryBuilder().from('sep_iua_malla', 'v')
        .innerJoin(CarreraPlan, 'c', 'c.id=v.carrera_id')
        .innerJoin(Materia, 'ma', 'ma.id=v.materia_id')
        .select('v.carrera_id', 'carreraId').addSelect('v.materia_id', 'materiaId').addSelect('ma.activo', 'activa')
        .where('c.plantel_id=:plantelId AND c.activo=:activo', { plantelId, activo: true })
        .getRawMany<{ carreraId: number | string; materiaId: number | string; activa: boolean | number | string }>(),
    ]);
    const preparacion = prepararIndicadores(carreras, malla.map(f => ({
      carreraId: Number(f.carreraId), materiaId: Number(f.materiaId), activa: Number(f.activa) === 1,
    })), distribuciones);
    return {
      planes: carreras.length,
      conDistribucion: distribuciones.length,
      preparacion,
      gruposActivos: grupos,
      clasesSinDocente,
      resoluciones,
    };
  }
  async auditoria(q: PaginacionDto) {
    const [datos, total] = await this.ds.manager.findAndCount(BitacoraAcademica, {
      where: {
        accion: In([
          'IUA_LOTE_IMPORTADO',
          'IUA_LOTE_VERIFICADO',
          'IUA_CONTEXTO_CONCILIADO',
          'IUA_PROGRAMA_PUBLICADO',
          'DISTRIBUCION_PLAN',
          'RVOE_REGISTRADO',
          'CERTIFICACION_CONFIGURADA',
          'RESOLUCION_ESTUDIOS',
          'RESOLUCION_REVISADA',
          'REVISION_CURRICULAR_VINCULADA',
        ]),
      },
      order: { id: 'DESC' },
      skip: (q.pagina - 1) * q.porPagina,
      take: q.porPagina,
    });
    return { datos, total, pagina: q.pagina, porPagina: q.porPagina };
  }
}
