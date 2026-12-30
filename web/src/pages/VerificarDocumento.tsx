import axios from 'axios';
import { useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useDatos } from '../hooks/useDatos';

interface Verificacion {
  folio: string; titulo: string; institucion: string; plantel: string; alumno: string; plan: string | null; emitidoEn: string; canceladoEn: string | null;
  grupo?: string; ciclo?: string; materias?: number; promedio?: number;
}

const fecha = (valor: string) => new Date(valor).toLocaleDateString('es-MX', { dateStyle: 'long', timeZone: 'America/Mexico_City' });

/** Página pública del código QR: confirma que la institución emitió el documento. */
export default function VerificarDocumentoPage() {
  const { codigo = '' } = useParams();
  return (
    <main className="login-fondo">
      <div className="login-caja">
        <h1>Verificación de documento</h1>
        <Resultado key={codigo} codigo={codigo} />
      </div>
    </main>
  );
}

function Resultado({ codigo }: { codigo: string }) {
  const { datos, cargando, error, recargar } = useDatos<Verificacion | 'INEXISTENTE' | null>(async () => {
    try {
      return (await api.get(`/documentos/verificar/${encodeURIComponent(codigo)}`)).data;
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.status === 404) return 'INEXISTENTE';
      throw e;
    }
  }, null);
  if (cargando) return <p role="status">Comprobando…</p>;
  if (error) return <p role="alert">{error} <button type="button" className="boton secundario" onClick={recargar}>Reintentar</button></p>;
  if (!datos) return null;
  if (datos === 'INEXISTENTE') return <p role="alert"><strong>Documento no encontrado.</strong> Revisa que la dirección esté completa. Si es correcta, la institución no emitió este documento.</p>;
  const filas: [string, string | number | null | undefined][] = [
    ['Folio', datos.folio], ['Documento', datos.titulo], ['Alumno', datos.alumno], ['Institución', datos.institucion], ['Plantel', datos.plantel],
    ['Plan de estudios', datos.plan], ['Grupo', datos.grupo], ['Ciclo', datos.ciclo], ['Materias con resultado', datos.materias],
    ['Promedio general', datos.promedio?.toFixed(2)], ['Emisión', fecha(datos.emitidoEn)],
  ];
  return (
    <>
      {datos.canceladoEn
        ? <p role="alert" className="mensaje-error"><strong>Documento cancelado</strong> el {fecha(datos.canceladoEn)}. Ya no es válido.</p>
        : <p role="status" className="mensaje-ok"><strong>Documento auténtico.</strong> Compara estos datos con los del papel.</p>}
      <dl className="verificacion-datos">
        {filas.filter(([, valor]) => valor !== null && valor !== undefined).map(([etiqueta, valor]) => <div key={etiqueta}><dt>{etiqueta}</dt><dd>{valor}</dd></div>)}
      </dl>
      <p className="texto-ayuda">Confirma lo que la institución registró en la fecha de emisión, no la situación actual del alumno.</p>
    </>
  );
}
