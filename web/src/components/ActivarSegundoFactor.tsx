import { FormEvent, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { CampoPassword } from './CampoPassword';
import { CodigoQr } from './CodigoQr';
import { CodigosRecuperacion } from './CodigosRecuperacion';
import { CodigoVerificacion } from './CodigoVerificacion';

/** Contraseña, vinculación de la aplicación y códigos de recuperación, en ese orden. */
export function ActivarSegundoFactor({ alTerminar }: { alTerminar: () => void }) {
  const [password, setPassword] = useState('');
  const [vinculo, setVinculo] = useState<{ secreto: string; uri: string } | null>(null);
  const [codigo, setCodigo] = useState('');
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent, accion: () => Promise<void>) => {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setError('');
    try { await accion(); } catch (err) { setError(mensajeDeError(err)); } finally { setEnviando(false); }
  };
  const iniciar = async () => {
    const { data } = await api.post<{ secreto: string; uri: string }>('/auth/segundo-factor/iniciar', { password });
    setPassword('');
    setVinculo(data);
  };
  const activar = async () => {
    const { data } = await api.post<{ codigos: string[] }>('/auth/segundo-factor/activar', { codigo });
    setVinculo(null);
    setCodigos(data.codigos);
  };

  if (codigos) return <CodigosRecuperacion codigos={codigos} alTerminar={alTerminar} />;
  return (
    <>
      {!vinculo ? (
        <form onSubmit={(e) => enviar(e, iniciar)} aria-busy={enviando}>
          <p>Necesitas una aplicación de autenticación en tu teléfono, como Google Authenticator o Microsoft Authenticator.</p>
          <div className="campo">
            <label htmlFor="segundo-factor-password">Confirma tu contraseña</label>
            <CampoPassword id="segundo-factor-password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button className="boton" disabled={enviando}>{enviando ? 'Verificando…' : 'Configurar aplicación'}</button>
        </form>
      ) : (
        <form onSubmit={(e) => enviar(e, activar)} aria-busy={enviando}>
          <p>Escanea este código con tu aplicación.</p>
          <CodigoQr texto={vinculo.uri} etiqueta="Código QR para vincular la aplicación de autenticación" />
          <p className="texto-ayuda">Si no puedes escanearlo, escribe esta clave: <code className="clave-manual">{vinculo.secreto.match(/.{1,4}/g)?.join(' ')}</code></p>
          <CodigoVerificacion id="segundo-factor-codigo" valor={codigo} cambiar={setCodigo} admiteRecuperacion={false} autoFocus />
          <button className="boton" disabled={enviando}>{enviando ? 'Verificando…' : 'Activar verificación'}</button>
        </form>
      )}
      {error && <p role="alert" className="mensaje-error">{error}</p>}
    </>
  );
}
