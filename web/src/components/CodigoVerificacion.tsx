interface Props {
  id: string;
  valor: string;
  cambiar: (valor: string) => void;
  /** El primer código de la activación solo puede venir de la aplicación. */
  admiteRecuperacion?: boolean;
  autoFocus?: boolean;
}

export function CodigoVerificacion({ id, valor, cambiar, admiteRecuperacion = true, autoFocus }: Props) {
  return (
    <div className="campo">
      <label htmlFor={id}>Código de verificación</label>
      <input
        id={id}
        value={valor}
        required
        autoFocus={autoFocus}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        spellCheck={false}
        inputMode={admiteRecuperacion ? 'text' : 'numeric'}
        maxLength={admiteRecuperacion ? 13 : 7}
        aria-describedby={`${id}-ayuda`}
        onChange={(e) => cambiar(e.target.value)}
      />
      <p id={`${id}-ayuda`} className="texto-ayuda">
        Escribe los 6 dígitos de tu aplicación{admiteRecuperacion ? ' o uno de tus códigos de recuperación' : ''}.
      </p>
    </div>
  );
}
