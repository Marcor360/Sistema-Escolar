import { Workbook } from 'exceljs';
import { EntityManager } from 'typeorm';
import {
  Alumno,
  Calificacion,
  CalificacionRecursamiento,
  ParticipacionAsignatura,
  CarreraPlan,
  DistribucionPlan,
  Grupo,
  GrupoMateria,
  Inscripcion,
  Materia,
  NivelAcademico,
  PeriodoAcademico,
  ResolucionEstudios,
  RvoeVersion,
} from '../entities';

export async function exportacionAcademica(m: EntityManager, plantelId: number) {
  const libro = new Workbook();
  function hoja(nombre: string, encabezados: string[], filas: (string | number | null | boolean)[][]) {
    const hoja = libro.addWorksheet(nombre);
    hoja.addRow(encabezados);
    hoja.addRows(filas);
    hoja.views = [{ state: 'frozen', ySplit: 1 }];
    hoja.getRow(1).font = { bold: true };
  }
  const niveles = await m.findBy(NivelAcademico, { plantelId });
  hoja(
    'Niveles',
    ['ID', 'Clave', 'Nombre'],
    niveles.map((n) => [n.id, n.clave, n.nombre]),
  );
  const carreras = await m.findBy(CarreraPlan, { plantelId });
  hoja(
    'Planes',
    ['ID', 'Clave', 'Nombre', 'Nivel', 'Versión'],
    carreras.map((c) => [c.id, c.clave, c.nombre, c.nivelId, c.versionPlan]),
  );
  const planes = await m.findBy(DistribucionPlan, { carrera: { plantelId } });
  hoja(
    'Datos del plan',
    ['Plan', 'Revisión', 'Duración', 'Periodicidad', 'Modalidad', 'Programa autorizado'],
    planes.map((p) => [p.carreraId, p.revision, p.duracion, p.periodicidad, p.modalidad, p.fuente]),
  );
  const catalogo = await m.getRepository(Materia).find({ select: { id: true, clave: true, nombre: true } });
  const materias = new Map(catalogo.map((c) => [c.id, c]));
  hoja(
    'Distribución',
    ['Plan', 'Periodo', 'ID materia', 'Clave', 'Materia', 'Tipo', 'Créditos', 'Horas', 'Requisitos'],
    planes.flatMap((p) =>
      p.materias.map((f) => [
        p.carreraId,
        f.periodo,
        f.materiaId,
        materias.get(f.materiaId)?.clave ?? '',
        materias.get(f.materiaId)?.nombre ?? '',
        f.tipo,
        f.creditos,
        f.horas,
        f.requisitos.join(', '),
      ]),
    ),
  );
  const periodos = await m.findBy(PeriodoAcademico, { plantelId });
  hoja(
    'Periodos',
    ['ID', 'Plan', 'Ciclo', 'Nombre', 'Tipo', 'Número'],
    periodos.map((p) => [p.id, p.carreraId, p.cicloId, p.nombre, p.tipo, p.numero]),
  );
  const grupos = await m.find(Grupo, { where: { plantelId }, loadEagerRelations: false });
  hoja(
    'Grupos',
    ['ID', 'Nombre', 'Plan', 'Periodo', 'Ciclo', 'Activo'],
    grupos.map((g) => [g.id, g.nombre, g.carreraId, g.periodoAcademicoId, g.cicloId, g.activo]),
  );
  const clases = await m.find(GrupoMateria, { where: { grupo: { plantelId } }, loadEagerRelations: false });
  hoja(
    'Clases',
    ['ID', 'Grupo', 'Materia', 'Nombre', 'Docente'],
    clases.map((c) => [c.id, c.grupoId, c.materiaId, materias.get(c.materiaId)?.nombre ?? '', c.docenteId]),
  );
  const alumnos = await m.find(Alumno, {
    where: { plantelId },
    loadEagerRelations: false,
    select: { id: true, matricula: true, estatus: true },
  });
  hoja(
    'Alumnos',
    ['ID', 'Matrícula', 'Estatus'],
    alumnos.map((a) => [a.id, a.matricula, a.estatus]),
  );
  const inscripciones = await m.find(Inscripcion, {
    where: { grupo: { plantelId } },
    loadEagerRelations: false,
  });
  hoja(
    'Inscripciones',
    ['ID', 'Alumno', 'Grupo', 'Estatus'],
    inscripciones.map((i) => [i.id, i.alumnoId, i.grupoId, i.estatus]),
  );
  const notas = await m.find(Calificacion, {
    where: { grupoMateria: { grupo: { plantelId } } },
    loadEagerRelations: false,
  });
  hoja(
    'Calificaciones',
    ['Alumno', 'Clase', 'Parcial', 'Calificación', 'Escala'],
    notas.map((n) => [n.alumnoId, n.grupoMateriaId, n.parcial, n.calificacion, n.escalaMaxima]),
  );
  const versiones = await m.findBy(RvoeVersion, { carrera: { plantelId } });
  hoja(
    'RVOE',
    ['Plan', 'Número', 'Desde', 'Referencia'],
    versiones.map((r) => [r.carreraId, r.numero, r.desde, r.evidencia]),
  );
  const originales = await m
    .createQueryBuilder()
    .from('sep_iua_publicaciones', 'pub')
    .innerJoin('carreras_planes', 'c', 'c.id=pub.carrera_id')
    .select('pub.carrera_id', 'plan')
    .addSelect('pub.no_rvoe', 'numero')
    .addSelect('pub.lote', 'lote')
    .where('c.plantel_id=:plantelId', { plantelId })
    .getRawMany<{ plan: number; numero: string; lote: string }>();
  hoja(
    'Publicación oficial',
    ['Plan', 'RVOE original', 'Lote'],
    originales.map((f) => [f.plan, f.numero, f.lote]),
  );
  const intentos = await m.findBy(ParticipacionAsignatura, { grupoMateria: { grupo: { plantelId } } });
  hoja(
    'Recursamientos',
    ['ID', 'Alumno', 'Clase', 'Intento', 'Estado'],
    intentos.map((f) => [f.id, f.alumnoId, f.grupoMateriaId, f.intento, f.estado]),
  );
  const notasRecursamiento = await m.findBy(CalificacionRecursamiento, {
    participacion: { grupoMateria: { grupo: { plantelId } } },
  });
  hoja(
    'Notas de recursamiento',
    ['Recursamiento', 'Parcial', 'Calificación', 'Escala'],
    notasRecursamiento.map((f) => [f.participacionId, f.parcial, f.calificacion, f.escalaMaxima]),
  );
  const resoluciones = await m.findBy(ResolucionEstudios, { carrera: { plantelId } });
  hoja(
    'Resoluciones',
    ['Plan', 'Alumno', 'Materia', 'Tipo', 'Folio', 'Fecha', 'Procedencia','Autoridad emisora','Referencia documental','Estado académico','Revisión documental','Revisión','Responsable de revisión','Fecha de revisión'],
    resoluciones.map((r) => [r.carreraId, r.alumnoId, r.materiaId, r.tipo, r.folio, r.fecha, r.procedencia,r.autoridadEmisora,r.referenciaDocumental,'Pendiente de conciliación',r.revisionDocumental??'Pendiente',r.revisionNumero,r.revisionUsuarioId??'',r.revisionFecha?.toISOString()??'']),
  );
  return Buffer.from(await libro.xlsx.writeBuffer());
}
