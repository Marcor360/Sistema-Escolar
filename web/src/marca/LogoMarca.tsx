import { useState } from 'react';
import { archivosBase } from '../api/client';
import { useMarca } from './MarcaContext';

/** Logo configurado; si falta o no carga, muestra el de IUA incluido en el sitio. */
export function LogoMarca({ placa = false }: { placa?: boolean }) {
  const { marca } = useMarca();
  const [fallido, setFallido] = useState<string | null>(null);
  if (!marca.logoUrl || fallido === marca.logoUrl) {
    return <img className="logo-marca" src="/icon-192.png" alt="Logo de IUA Universidad" />;
  }
  return (
    <img
      className={placa ? 'logo-marca placa-logo' : 'logo-marca'}
      src={archivosBase + marca.logoUrl}
      alt={marca.nombreInstitucion}
      onError={() => setFallido(marca.logoUrl)}
    />
  );
}
