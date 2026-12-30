import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { ActivarSegundoFactor } from './ActivarSegundoFactor';
import { CampoPassword } from './CampoPassword';
import { CodigosRecuperacion } from './CodigosRecuperacion';
import { CodigoVerificacion } from './CodigoVerificacion';

interface Estado { disponible: boolean; obligatorio: boolean; activo: boolean; codigosRestantes: number }
type Tarea = 'activar' | 'codigos' | 'desactivar';

/** Sección de Mi cuenta. No se muestra mientras el servidor no tenga configurada la verificación. */
export function SegundoFactorCuenta() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [tarea, setTarea] = useState<Tarea | null>(null);
  const [password, setPassword] = useState('');
  const [codigo, setCodigo] = useState('');
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(async () => {
    try { setEstado((await api.get<Estado>('/auth/segundo-factor')).data); } catch (err) { setError(mensajeDeError(err)); }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);

  const elegir = (siguiente: Tarea | null) => { setTarea(siguiente); setPassword(''); setCodigo(''); setCodigos(null); setError(''); };
  const terminar = () => { elegir(null); void cargar(); };
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setError('');
    try {
      if (tarea === 'codigos') setCodigos((await api.post<{ codigos: string[] }>('/auth/segundo-factor/codigos', { codigo })).data.codigos);
      else {
        await api.post('/auth/segundo-factor/desactivar', { password, codigo });
        if (estado?.obligatorio) elegir('activar'); else terminar();
        await cargar();
      }
    } catch (err) { setError(mensajeDeError(err)); } finally { setEnviando(false); }
  };

  if (!estado) return error ? <section className="panel"><h2>Verificación en dos pasos</h2><p role="alert" className="mensaje-error">{error}</p></section> : null;
  if (!estado.disponible) return null;
  return (
    <section className="panel cuenta-seguridad" aria-labelledby="titulo-segundo-factor">
      <h2 id="titulo-segundo-factor">Verificación en dos pasos</h2>
      {estado.activo
        ? <p><span className="sello ok">Activa</span> Te quedan {estado.codigosRestantes} códigos de recuperación.</p>
        : <p>Protege tu cuenta pidiendo un código de tu teléfono además de la contraseña.</p>}
      {!tarea && (
        <div className="cuenta-acciones">
          {!estado.activo && <button type="button" className="boton" onClick={() => elegir('activar')}>Activar verificación</button>}
          {estado.activo && <button type="button" className="boton secundario" onClick={() => elegir('codigos')}>Generar códigos nuevos</button>}
          {estado.activo && <button type="button" className="boton secundario" onClick={() => elegir('desactivar')}>{estado.obligatorio ? 'Cambiar de teléfono' : 'Desactivar'}</button>}
        </div>
      )}
      {tarea === 'activar' && <ActivarSegundoFactor alTerminar={terminar} />}
      {codigos && <CodigosRecuperacion codigos={codigos} alTerminar={terminar} />}
      {tarea && tarea !== 'activar' && !codigos && (
        <form onSubmit={enviar} aria-busy={enviando}>
          <p>{tarea === 'codigos' ? 'Los códigos anteriores dejarán de funcionar.' : estado.obligatorio
            ? 'Tu rol requiere la verificación: al retirar este teléfono tendrás que vincular otro enseguida.'
            : 'Tu cuenta volverá a pedir solo la contraseña.'}</p>
          {tarea === 'desactivar' && (
            <div className="campo">
              <label htmlFor="retirar-password">Confirma tu contraseña</label>
              <CampoPassword id="retirar-password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          )}
          <CodigoVerificacion id="retirar-codigo" valor={codigo} cambiar={setCodigo} />
          <button className="boton" disabled={enviando}>{enviando ? 'Verificando…' : 'Continuar'}</button>
        </form>
      )}
      {tarea && !codigos && <button type="button" className="enlace" disabled={enviando} onClick={terminar}>Cancelar</button>}
      {error && <p role="alert" className="mensaje-error">{error}</p>}
    </section>
  );
}
