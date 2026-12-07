import { SelectorBuscable } from '../../components/SelectorBuscable';

export const filtrosVacios = { nivelId: '', carreraId: '', periodoAcademicoId: '', grupoId: '', estatus: '' };
type Filtros = typeof filtrosVacios;
export function FiltrosAcademicos({
  plantelId,
  valor,
  cambiar,
}: {
  plantelId: string;
  valor: Filtros;
  cambiar: (f: Filtros) => void;
}) {
  const { nivelId, carreraId, periodoAcademicoId } = valor;
  return (
    <>
      {plantelId && (
        <SelectorBuscable<{ id: number; nombre: string }>
          etiqueta="Nivel académico"
          ruta="/academico/catalogos/niveles"
          filtros={{ inactivos: 'true', plantelId }}
          requerido={false}
          valor={nivelId}
          texto={(n) => n.nombre}
          cambiar={(nivelId) => cambiar({ ...filtrosVacios, estatus: valor.estatus, nivelId })}
        />
      )}
      {nivelId && (
        <SelectorBuscable<{ id: number; nombre: string; versionPlan: string }>
          etiqueta="Carrera y plan"
          ruta="/academico/catalogos/carreras"
          filtros={{ inactivos: 'true', plantelId, nivelId }}
          requerido={false}
          valor={carreraId}
          texto={(c) => c.nombre + ' · ' + c.versionPlan}
          cambiar={(carreraId) => cambiar({ ...valor, carreraId, periodoAcademicoId: '', grupoId: '' })}
        />
      )}
      {carreraId && (
        <SelectorBuscable<{ id: number; nombre: string; cicloId: number }>
          etiqueta="Periodo académico"
          ruta="/academico/catalogos/periodos"
          filtros={{ inactivos: 'true', plantelId, carreraId }}
          requerido={false}
          valor={periodoAcademicoId}
          texto={(p) => p.nombre + ' · Ciclo ' + p.cicloId}
          cambiar={(periodoAcademicoId) => cambiar({ ...valor, periodoAcademicoId, grupoId: '' })}
        />
      )}
      {periodoAcademicoId && (
        <SelectorBuscable<{ id: number; nombre: string }>
          etiqueta="Grupo"
          ruta="/academico/grupos"
          filtros={{ inactivos: 'true', plantelId, nivelId, carreraId, periodoAcademicoId }}
          requerido={false}
          valor={valor.grupoId}
          texto={(g) => g.nombre}
          cambiar={(grupoId) => cambiar({ ...valor, grupoId })}
        />
      )}
      <label>
        Estatus del alumno
        <select value={valor.estatus} onChange={(e) => cambiar({ ...valor, estatus: e.target.value })}>
          <option value="">Todos</option>
          <option value="ACTIVO">Activo</option>
          <option value="BAJA">Baja</option>
          <option value="EGRESADO">Egresado</option>
        </select>
      </label>
    </>
  );
}
