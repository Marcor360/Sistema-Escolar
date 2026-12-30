import { useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { SoloEdicion } from '../auth/SoloConsulta';
import { Encabezado } from '../components/Encabezado';
import { SelectorBuscable } from '../components/SelectorBuscable';
import { useDialogoMotivo } from '../components/useDialogoMotivo';
import { useDatos } from '../hooks/useDatos';

type Tipo = 'CONSTANCIA' | 'KARDEX';
interface Alumno { id: number; matricula: string; usuario: { nombre: string; apellidoPaterno: string; apellidoMaterno?: string | null } }
interface Documento { id: number; folio: string; tipo: Tipo; emitidoEn: string; canceladoEn: string | null }

const NOMBRES: Record<Tipo, string> = { CONSTANCIA: 'Constancia de estudios', KARDEX: 'Kárdex' };
const nombreDe = ({ matricula, usuario }: Alumno) =>
  `${matricula} · ${[usuario.nombre, usuario.apellidoPaterno, usuario.apellidoMaterno].filter(Boolean).join(' ')}`;

export default function DocumentosPage() {
  const [alumno, setAlumno] = useState<Alumno>();
  return (
    <>
      <Encabezado titulo="Constancias y kárdex" detalle="Documentos en PDF con folio y código QR para comprobar su autenticidad" />
      <section className="panel">
        <h2>Elige al alumno</h2>
        <SelectorBuscable<Alumno> ruta="/alumnos" etiqueta="Alumno" valor={alumno ? String(alumno.id) : ''} cambiar={() => {}} alSeleccionar={setAlumno} texto={nombreDe} />
      </section>
      {alumno && <DocumentosAlumno key={alumno.id} alumnoId={alumno.id} />}
    </>
  );
}

function DocumentosAlumno({ alumnoId }: { alumnoId: number }) {
  const { datos, cargando, error, recargar } = useDatos<Documento[]>(async () => (await api.get('/documentos', { params: { alumnoId } })).data, []);
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [errorOperacion, setErrorOperacion] = useState('');
  const motivo = useDialogoMotivo();

  const ejecutar = async (operacion: () => Promise<void>) => {
    setEnviando(true);
    setMensaje('');
    setErrorOperacion('');
    try {
      await operacion();
    } catch (e) {
      setErrorOperacion(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  };
  const emitir = (tipo: Tipo) => ejecutar(async () => {
    const { data } = await api.post<Documento>('/documentos', { alumnoId, tipo });
    setMensaje(`Documento emitido con folio ${data.folio}.`);
    recargar();
  });
  const descargar = (documento: Documento) => ejecutar(async () => {
    const { data } = await api.get(`/documentos/${documento.id}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(data);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `${documento.folio}.pdf`;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
  const cancelar = (documento: Documento) => motivo.abrir({
    titulo: `Cancelar ${documento.folio}`, minimo: 5, maximo: 300,
    advertencia: 'Al escanear su código aparecerá como cancelado. No se puede revertir.',
    ejecutar: async (texto) => {
      await api.post(`/documentos/${documento.id}/cancelar`, { motivo: texto });
      setMensaje(`Documento ${documento.folio} cancelado.`);
      recargar();
    },
  });

  return (
    <section className="panel">
      {motivo.elemento}
      <h2>Documentos emitidos</h2>
      <p className="texto-ayuda">La constancia usa la inscripción activa. El kárdex incluye solo calificaciones definitivas con evaluación cerrada.</p>
      <SoloEdicion><div className="acciones">
        <button type="button" className="boton" disabled={enviando} onClick={() => void emitir('CONSTANCIA')}>Emitir constancia</button>
        <button type="button" className="boton" disabled={enviando} onClick={() => void emitir('KARDEX')}>Emitir kárdex</button>
      </div></SoloEdicion>
      {errorOperacion && <p className="mensaje-error" role="alert">{errorOperacion}</p>}
      {mensaje && <p className="mensaje-ok" role="status">{mensaje}</p>}
      {error && <p className="mensaje-error" role="alert">{error} <button type="button" className="boton secundario" onClick={recargar}>Reintentar</button></p>}
      {cargando && <p role="status">Cargando documentos…</p>}
      {!cargando && !error && datos.length === 0 && <p>Este alumno todavía no tiene documentos emitidos.</p>}
      {datos.length > 0 && (
        <div className="tabla-contenedor">
          <table className="tabla">
            <thead><tr><th>Folio</th><th>Documento</th><th>Emisión</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              {datos.map((d) => (
                <tr key={d.id}>
                  <td>{d.folio}</td>
                  <td>{NOMBRES[d.tipo]}</td>
                  <td>{new Date(d.emitidoEn).toLocaleDateString('es-MX')}</td>
                  <td>{d.canceladoEn ? 'Cancelado' : 'Válido'}</td>
                  <td className="acciones">
                    <button type="button" className="boton secundario" aria-label={`Descargar ${d.folio}`} disabled={enviando} onClick={() => void descargar(d)}>Descargar</button>
                    {!d.canceladoEn && <SoloEdicion><button type="button" className="boton secundario" aria-label={`Cancelar ${d.folio}`} disabled={enviando} onClick={() => cancelar(d)}>Cancelar</button></SoloEdicion>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
