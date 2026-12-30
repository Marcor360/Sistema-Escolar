import { ErrorVisible } from './api/errores';
import * as SecureStore from './almacen-seguro';

const PREFERENCIA = 'escolar_biometria_usuario';
const GUARDIA = 'escolar_biometria_guardia';
let revision = 0;
let preferencias: Promise<void> = Promise.resolve();
function serializarPreferencia(accion: () => Promise<void>): Promise<void> {
  const operacion = preferencias.then(accion);
  preferencias = operacion.catch(() => undefined);
  return operacion;
}

/** SecureStore delega al sistema operativo; nunca se guardan huellas ni rostros. */
export function biometriaDisponible(): boolean {
  return typeof SecureStore.canUseBiometricAuthentication === 'function' && SecureStore.canUseBiometricAuthentication();
}
export async function preferenciaBiometrica(): Promise<number | null> {
  const valor = await SecureStore.getItemAsync(PREFERENCIA);
  if (!valor || !/^[1-9]\d*$/.test(valor)) return null;
  return Number(valor);
}
export async function habilitarBiometria(usuarioId: number): Promise<void> {
  const intento = ++revision;
  if (!biometriaDisponible()) throw new ErrorVisible('Este dispositivo no tiene biometría disponible o configurada.');
  try {
    await SecureStore.setItemAsync(GUARDIA, String(usuarioId), {
      requireAuthentication: true,
      authenticationPrompt: 'Activa el acceso biométrico a tu cuenta escolar',
    });
    const verificado = await desbloquearBiometria(usuarioId);
    if (!verificado) throw new ErrorVisible('No se autorizó la biometría.');
    await serializarPreferencia(async () => {
      if (intento !== revision) throw new ErrorVisible('La sesión cambió durante la activación biométrica.');
      await SecureStore.setItemAsync(PREFERENCIA, String(usuarioId));
    });
  } catch (error) {
    if (intento === revision) await SecureStore.deleteItemAsync(GUARDIA).catch(() => undefined);
    throw error;
  }
}
export async function desbloquearBiometria(usuarioId: number): Promise<boolean> {
  try {
    const identidad = await SecureStore.getItemAsync(GUARDIA, {
      requireAuthentication: true,
      authenticationPrompt: 'Desbloquea tu cuenta escolar',
    });
    return identidad === String(usuarioId);
  } catch {
    return false;
  }
}
export async function borrarPreferenciaBiometrica(): Promise<void> {
  revision++;
  await serializarPreferencia(async () => {
    await SecureStore.deleteItemAsync(PREFERENCIA);
    await SecureStore.deleteItemAsync(GUARDIA);
  });
}
