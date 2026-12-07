import { Workbook } from 'exceljs';
import { EntityManager } from 'typeorm';
import {
  Alumno,
  Calificacion,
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
  const resoluciones = await m.findBy(ResolucionEstudios, { carrera: { plantelId } });
  hoja(
    'Resoluciones',
    ['Plan', 'Alumno', 'Materia', 'Tipo', 'Folio', 'Fecha', 'Procedencia'],
    resoluciones.map((r) => [r.carreraId, r.alumnoId, r.materiaId, r.tipo, r.folio, r.fecha, r.procedencia]),
  );
  return Buffer.from(await libro.xlsx.writeBuffer());
}
