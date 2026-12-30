import { GrupoMateria } from '../entities/grupo-materia.entity';

/** Clase con el docente reducido a su identidad: sin contacto, cédula ni datos de cuenta. */
export function clasePublica(clase: GrupoMateria) {
  const { docente } = clase;
  return {
    ...clase,
    docente: docente && {
      id: docente.id,
      usuarioId: docente.usuarioId,
      numEmpleado: docente.numEmpleado,
      estatus: docente.estatus,
      usuario: {
        id: docente.usuario.id,
        nombre: docente.usuario.nombre,
        segundoNombre: docente.usuario.segundoNombre,
        apellidoPaterno: docente.usuario.apellidoPaterno,
        apellidoMaterno: docente.usuario.apellidoMaterno,
        activo: docente.usuario.activo,
      },
    },
  };
}
