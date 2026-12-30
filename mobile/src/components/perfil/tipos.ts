export interface Perfil {
  matricula: string;
  estatus: string;
  curp: string | null;
  tutorNombre: string | null;
  tutorTelefono: string | null;
  fechaNacimiento: string | null;
  direccion: string | null;
  usuario: {
    correoPersonal: string | null;
    telefono: string | null;
    nombreCompleto?: string;
    nombre: string;
    segundoNombre?: string | null;
    apellidoPaterno: string;
    apellidoMaterno?: string | null;
    email: string;
  };
}
