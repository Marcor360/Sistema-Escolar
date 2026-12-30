/** Dirección consulta lo mismo que control escolar y finanzas; para modificar conserva solo sus roles. */
export function rolesDeConsulta(roles: readonly string[]): readonly string[] {
  return roles.includes('DIRECTOR') ? [...new Set([...roles, 'ADMINISTRATIVO', 'FINANZAS'])] : roles;
}
