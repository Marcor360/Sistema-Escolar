import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LogoMarca } from './LogoMarca';

const marca = { nombreInstitucion: 'IUA', logoUrl: null as string | null };
vi.mock('./MarcaContext', () => ({ useMarca: () => ({ marca }) }));
afterEach(() => { cleanup(); marca.logoUrl = null; });

it('muestra el logo de IUA cuando no hay uno configurado', () => {
  render(<LogoMarca />);
  expect(screen.getByAltText('Logo de IUA Universidad').getAttribute('src')).toBe('/icon-192.png');
});

it('sustituye un logo que no carga y reintenta cuando cambia', () => {
  marca.logoUrl = '/uploads/marca-logo-1.webp';
  const { rerender } = render(<LogoMarca placa />);
  expect(screen.getByAltText('IUA').className).toContain('placa-logo');
  fireEvent.error(screen.getByAltText('IUA'));
  expect(screen.getByAltText('Logo de IUA Universidad')).toBeTruthy();

  marca.logoUrl = '/uploads/marca-logo-2.webp';
  rerender(<LogoMarca placa />);
  expect(screen.getByAltText('IUA').getAttribute('src')).toContain('marca-logo-2.webp');
});
