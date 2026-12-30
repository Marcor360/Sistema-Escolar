import { base32, codigoTotp, generarSecreto, pasoDe, uriTotp, verificarTotp } from './totp';

describe('TOTP', () => {
  const secreto = Buffer.from('12345678901234567890');

  it.each([
    [59, '287082'], [1111111109, '081804'], [1111111111, '050471'],
    [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130'],
  ])('cumple el vector de RFC 6238 en el segundo %i', (segundo, codigo) => {
    expect(codigoTotp(secreto, pasoDe(segundo * 1000))).toBe(codigo);
  });

  it.each([['f', 'MY'], ['fo', 'MZXQ'], ['foo', 'MZXW6'], ['foob', 'MZXW6YQ'], ['fooba', 'MZXW6YTB'], ['foobar', 'MZXW6YTBOI']])(
    'codifica %s como RFC 4648', (texto, esperado) => expect(base32(Buffer.from(texto))).toBe(esperado),
  );

  it('acepta un intervalo de desfase, nunca dos, y no repite un código usado', () => {
    const ahora = 1_800_000_000_000, paso = pasoDe(ahora);
    for (const desfase of [-1, 0, 1]) expect(verificarTotp(secreto, codigoTotp(secreto, paso + desfase), 0, ahora)).toBe(paso + desfase);
    for (const desfase of [-2, 2]) expect(verificarTotp(secreto, codigoTotp(secreto, paso + desfase), 0, ahora)).toBeNull();
    expect(verificarTotp(secreto, codigoTotp(secreto, paso), paso, ahora)).toBeNull();
    expect(verificarTotp(secreto, 'ABCDE-FGHIJ', 0, ahora)).toBeNull();
  });

  it('genera secretos de 160 bits y un enlace que codifica los nombres', () => {
    expect(base32(generarSecreto())).toHaveLength(32);
    expect(uriTotp(secreto, 'ana@example.test', 'Escuela Ñ')).toBe(
      'otpauth://totp/Escuela%20%C3%91:ana%40example.test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Escuela%20%C3%91');
  });
});
