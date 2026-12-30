import { EntityManager, In } from 'typeorm';
import { JwtUser } from '../common/current-user.decorator';
import { CarreraPlan, CicloEscolar, ConceptoPago, Docente, Grupo, Materia, NivelAcademico, PeriodoAcademico, Plantel, UsuarioPlantel } from '../entities';
import type { CargosService } from '../finanzas/cargos.service';
import { TIPOS_CARGABLES } from './carga-finanzas';
import { Fila } from './carga-comun';
import type { TipoPlantilla } from './plantillas';

const MAXIMO = 2000;
const SEPARADOR = ' | ';

type Catalogo = 'planteles' | 'ciclos' | 'niveles' | 'carreras' | 'periodos' | 'grupos' | 'materias' | 'docentes' | 'conceptos' | 'cargos';

/** Columnas que se eligen de un catálogo real. La celda admite el valor solo o «valor | descripción». */
export const CATALOGOS_PLANTILLA: Partial<Record<TipoPlantilla, Record<string, Catalogo>>> = {
  ALUMNOS: { plantelId: 'planteles' },
  DOCENTES: { plantelIds: 'planteles' },
  PERSONAL: { plantelIds: 'planteles' },
  INSCRIPCIONES: { grupoId: 'grupos' },
  GRUPOS: { plantelId: 'planteles', cicloId: 'ciclos', nivelId: 'niveles', carreraId: 'carreras', periodoAcademicoId: 'periodos' },
  NIVELES: { plantelId: 'planteles' },
  CARRERAS: { plantelId: 'planteles', nivelId: 'niveles' },
  PERIODOS: { plantelId: 'planteles', carreraId: 'carreras', cicloId: 'ciclos' },
  ASIGNACIONES: { grupoId: 'grupos', materiaClave: 'materias', numEmpleado: 'docentes' },
  CARGOS: { conceptoClave: 'conceptos', cicloId: 'ciclos' },
  PAGOS: { cargoId: 'cargos' },
};

const opcion = (valor: string | number, ...detalle: (string | number | null | undefined)[]) =>
  [valor, detalle.filter(Boolean).join(' · ').replace(/[|;\s]+/g, ' ').slice(0, 120)].join(SEPARADOR);

/** Deja solo el valor de las opciones elegidas en la lista desplegable. */
export function quitarDescripciones(tipo: string, filas: Fila[]): Fila[] {
  const campos = Object.keys(CATALOGOS_PLANTILLA[tipo as TipoPlantilla] ?? {});
  const valor = (texto: string) => texto.split(SEPARADOR)[0].trim();
  return filas.map((fila) => ({
    ...fila,
    ...Object.fromEntries(campos.filter((c) => fila[c]).map((c) => [c, c.endsWith('Ids') ? fila[c].split(';').map(valor).join(';') : valor(fila[c])])),
  }));
}

/** Opciones vigentes dentro del alcance del usuario para cada columna de catálogo. */
export async function opcionesDePlantilla(tipo: TipoPlantilla, manager: EntityManager, user: JwtUser, permitidos: number[] | null, cargos: CargosService) {
  const alcance = permitidos === null ? {} : { plantelId: In(permitidos) };
  const nombres = new Map((await manager.getRepository(Plantel).find({
    where: { activo: true, ...(permitidos === null ? {} : { id: In(permitidos) }) }, order: { nombre: 'ASC' },
  })).map((p) => [p.id, p.nombre]));
  const vigentes = async () => manager.getRepository(CicloEscolar).find({ where: { estado: In(['ACTIVO', 'PREPARACION']) }, order: { fechaInicio: 'DESC' } });
  const consultas: Record<Catalogo, () => Promise<string[]>> = {
    planteles: async () => [...nombres].map(([id, nombre]) => opcion(id, nombre)),
    ciclos: async () => (await vigentes()).map((c) => opcion(c.id, c.clave, c.nombre)),
    niveles: async () => (await manager.getRepository(NivelAcademico).find({ where: { activo: true, ...alcance }, order: { nombre: 'ASC' }, take: MAXIMO }))
      .map((n) => opcion(n.id, n.nombre, nombres.get(n.plantelId))),
    carreras: async () => (await manager.getRepository(CarreraPlan).find({ where: { activo: true, ...alcance }, order: { nombre: 'ASC' }, take: MAXIMO }))
      .map((c) => opcion(c.id, c.nombre, c.versionPlan, nombres.get(c.plantelId))),
    periodos: async () => (await manager.getRepository(PeriodoAcademico).find({
      where: { activo: true, ...alcance, ciclo: { estado: In(['ACTIVO', 'PREPARACION']) } }, relations: { carrera: true, ciclo: true }, order: { nombre: 'ASC' }, take: MAXIMO,
    })).map((p) => opcion(p.id, p.nombre, p.carrera.nombre, p.ciclo.clave, nombres.get(p.plantelId))),
    grupos: async () => (await manager.getRepository(Grupo).find({
      where: { activo: true, tipo: 'REGULAR', ...alcance, ciclo: { estado: In(['ACTIVO', 'PREPARACION']) } }, order: { nombre: 'ASC' }, take: MAXIMO,
    })).map((g) => opcion(g.id, g.nombre, g.ciclo.clave, g.plantel.nombre)),
    materias: async () => (await manager.getRepository(Materia).find({ where: { activo: true }, order: { nombre: 'ASC' }, take: MAXIMO }))
      .map((m) => opcion(m.clave, m.nombre)),
    docentes: async () => {
      const sedes = await manager.getRepository(UsuarioPlantel).find({ where: { activo: true, plantelId: In([...nombres.keys()]) }, loadEagerRelations: false });
      const docentes = await manager.getRepository(Docente).find({ where: { estatus: 'ACTIVO', usuario: { activo: true } }, order: { numEmpleado: 'ASC' } });
      const planteles = new Map<number, string[]>();
      for (const s of sedes) planteles.set(s.usuarioId, [...(planteles.get(s.usuarioId) ?? []), nombres.get(s.plantelId)!]);
      return docentes.filter((d) => planteles.has(d.usuarioId)).slice(0, MAXIMO)
        .map((d) => opcion(d.numEmpleado, d.usuario.nombreCompleto, planteles.get(d.usuarioId)!.join(', ')));
    },
    conceptos: async () => (await manager.getRepository(ConceptoPago).find({ where: { activo: true, tipo: In(TIPOS_CARGABLES) }, order: { clave: 'ASC' }, take: MAXIMO }))
      .map((c) => opcion(c.clave, c.nombre, `$${c.montoBase}`)),
    cargos: async () => (await cargos.adeudos(user)).slice(0, MAXIMO)
      .map((c) => opcion(c.id, c.alumno.matricula, c.descripcion, `saldo $${c.saldo}`)),
  };
  const opciones: Record<string, string[]> = {};
  for (const [campo, catalogo] of Object.entries(CATALOGOS_PLANTILLA[tipo] ?? {})) opciones[campo] = await consultas[catalogo]();
  return opciones;
}
