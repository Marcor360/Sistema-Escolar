import { useState } from 'react';

export function CodigosRecuperacion({ codigos, alTerminar }: { codigos: string[]; alTerminar: () => void }) {
  const [guardados, setGuardados] = useState(false);
  const [aviso, setAviso] = useState('');
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(codigos.join('\n'));
      setAviso('Códigos copiados.');
    } catch {
      setAviso('No se pudieron copiar. Anótalos a mano.');
    }
  };
  return (
    <section aria-label="Códigos de recuperación">
      <h3>Guarda tus códigos de recuperación</h3>
      <p>Cada código sirve una sola vez para entrar si pierdes tu teléfono. No volverán a mostrarse.</p>
      <ul className="codigos-recuperacion">{codigos.map((codigo) => <li key={codigo}><code>{codigo}</code></li>)}</ul>
      <button type="button" className="boton secundario" onClick={() => void copiar()}>Copiar códigos</button>
      {aviso && <p role="status">{aviso}</p>}
      <p><label className="casilla"><input type="checkbox" checked={guardados} onChange={(e) => setGuardados(e.target.checked)} />Ya guardé mis códigos en un lugar seguro</label></p>
      <button type="button" className="boton" disabled={!guardados} onClick={alTerminar}>Continuar</button>
    </section>
  );
}
