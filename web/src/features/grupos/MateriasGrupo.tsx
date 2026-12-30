import { SoloEdicion } from '../../auth/SoloConsulta';
import { FormEvent } from 'react';
import { SelectorBuscable } from '../../components/SelectorBuscable';
import type { Grupo, Materia, Docente, GrupoMateria } from './tipos';
import type * as React from 'react';
interface Props {
seleccionado: Grupo;
reasignando: number | null;
nuevoDocente: string;
setNuevoDocente: React.Dispatch<React.SetStateAction<string>>;
enviando: boolean;
operar: (ruta: string, metodo: 'delete' | 'patch', datos?: object) => Promise<void>;
setReasignando: React.Dispatch<React.SetStateAction<number | null>>;
asignarMateria: (e: FormEvent) => Promise<void>;
materiaId: string;
setMateriaId: React.Dispatch<React.SetStateAction<string>>;
materias: Materia[];
docenteId: string;
setDocenteId: React.Dispatch<React.SetStateAction<string>>;
asignaciones: GrupoMateria[];
}
export function MateriasGrupo({ seleccionado, reasignando, nuevoDocente, setNuevoDocente, enviando, operar, setReasignando, asignarMateria, materiaId, setMateriaId, materias, docenteId, setDocenteId, asignaciones }: Props) { return (<section className="panel">
            <h2>Materias del grupo {seleccionado.nombre} · {seleccionado.ciclo.clave} · {seleccionado.plantel?.nombre}</h2>
            <p role="status"><strong>{asignaciones.filter(gm => gm.docente).length} de {asignaciones.length} materias con docente</strong> · {asignaciones.filter(gm => !gm.docente).length} pendientes</p>
            {reasignando && <div className="fila"><p>Materia: {asignaciones.find(gm => gm.id === reasignando)?.materia.nombre}</p><SelectorBuscable<Docente> ruta="/docentes" valor={nuevoDocente} cambiar={setNuevoDocente}
              etiqueta="Nuevo docente" filtros={{ plantelId: seleccionado.plantel?.id }} texto={(d) => `${d.numEmpleado} — ${d.usuario.nombre} ${d.usuario.apellidoPaterno}`} />
              <button disabled={enviando || !nuevoDocente} onClick={() => operar(`/academico/grupo-materias/${reasignando}/docente/${nuevoDocente}`, 'patch')}>Confirmar reasignación</button>
              <button onClick={() => setReasignando(null)}>Cancelar</button></div>}
            <SoloEdicion><p className="texto-ayuda">Solo aparecen las materias que aún no están asignadas. Si ya tiene una materia y falta su profesor, utiliza Asignar docente en la tabla. El docente se asigna a este grupo, no a todo el catálogo.</p>
            <form onSubmit={asignarMateria} className="fila" style={{ marginBottom: 14 }}>
              <div className="campo"><label htmlFor="grupos-campo-7">Materia</label>
                <select id="grupos-campo-7" required disabled={enviando} value={materiaId} onChange={(e) => setMateriaId(e.target.value)}>
                  <option value="">Selecciona…</option>
                  {materias.filter(m => !asignaciones.some(a => a.materia.id === m.id)).map((m) => <option key={m.id} value={m.id}>{m.clave} — {m.nombre}</option>)}
                </select>
              </div>
              <SelectorBuscable<Docente> ruta="/docentes" valor={docenteId} cambiar={setDocenteId} etiqueta="Docente" requerido={false} deshabilitado={enviando}
                filtros={{ plantelId: seleccionado.plantel?.id }} texto={(d) => `${d.numEmpleado} — ${d.usuario.nombre} ${d.usuario.apellidoPaterno}`} />
              <button disabled={enviando || !materiaId} className="boton">Asignar materia</button>
            </form></SoloEdicion>
            <div className="tabla-contenedor" role="region" aria-label="Materias asignadas al grupo" tabIndex={0}><table className="tabla">
              <thead><tr><th>Materia</th><th>Docente</th><th>Correcciones</th></tr></thead>
              <tbody>
                {asignaciones.map((gm) => (
                  <tr key={gm.id}>
                    <td>{gm.materia.clave} — {gm.materia.nombre}</td>
                    <td>{gm.docente ? `${gm.docente.usuario.nombre} ${gm.docente.usuario.apellidoPaterno}` : <span className="sello aviso">Sin docente</span>}</td>
                    <td><SoloEdicion><button disabled={enviando} onClick={() => { setReasignando(gm.id); setNuevoDocente(''); }}>{gm.docente ? 'Reasignar docente' : 'Asignar docente'}</button>
                      <button disabled={enviando} onClick={() => operar(`/academico/grupo-materias/${gm.id}`, 'delete')}>Quitar materia</button></SoloEdicion></td>
                  </tr>
                ))}
                {asignaciones.length === 0 && <tr><td className="vacio" colSpan={3}>Sin materias asignadas.</td></tr>}
              </tbody>
            </table></div>
          </section>); }
