export type FilaMalla = { carreraId: number; materiaId: number; activa: boolean };
type Carrera = { id: number; nombre: string; versionPlan: string };
type Distribucion = { carreraId: number; materias: readonly { materiaId: number }[] };

export function prepararIndicadores(carreras: readonly Carrera[], malla: readonly FilaMalla[], distribuciones: readonly Distribucion[]) {
  const porCarrera = new Map<number, Map<number, boolean>>();
  for (const f of malla) {
    const materias = porCarrera.get(f.carreraId) ?? new Map<number, boolean>();
    materias.set(f.materiaId, f.activa);
    porCarrera.set(f.carreraId, materias);
  }
  const distribuidas = new Map(distribuciones.map(d => [d.carreraId, new Set(d.materias.map(m => m.materiaId))]));
  return carreras.flatMap(c => {
    const oficiales = porCarrera.get(c.id);
    if (!oficiales?.size) return [];
    const capturadas = distribuidas.get(c.id);
    const total = oficiales.size;
    const validas = [...oficiales].filter(([id, activa]) => activa && capturadas?.has(id)).length;
    const inactivas = [...oficiales.values()].filter(activa => !activa).length;
    const ajenas = [...(capturadas ?? [])].filter(id => !oficiales.has(id)).length;
    return [{ carreraId: c.id, carrera: c.nombre, versionPlan: c.versionPlan, total, capturadas: validas,
      faltantes: total - validas, inactivas, ajenas, completa: total === validas && ajenas === 0 }];
  });
}
