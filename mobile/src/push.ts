import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import * as SecureStore from './almacen-seguro';
import * as Crypto from 'expo-crypto';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api } from './api/client';
import { ErrorVisible } from './api/errores';

if (Platform.OS !== 'web') Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
const INSTALACION = 'escolar_push_instalacion';
let revisionPreferencias = 0;
let operacionesPreferencias: Promise<void> = Promise.resolve();
function serializarPreferencia(accion: () => Promise<void>): Promise<void> {
  const operacion = operacionesPreferencias.then(accion);
  operacionesPreferencias = operacion.catch(() => undefined);
  return operacion;
}
function proyectoExpo(): string | undefined {
  return Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
}
/** Requiere proyecto de Expo y, en Android, Firebase incluido en la compilación. */
export function avisosDisponibles(): boolean {
  if (Platform.OS === 'web' || !proyectoExpo()) return false;
  return Platform.OS !== 'android' || Constants.expoConfig?.extra?.firebaseAndroid === true;
}
async function instalacion() {
  const previa = await SecureStore.getItemAsync(INSTALACION);
  if (previa) return previa;
  const nueva = Crypto.randomUUID(); await SecureStore.setItemAsync(INSTALACION, nueva); return nueva;
}
export async function activarPush(usuarioId: number, solicitarPermiso = true) {
  if (Platform.OS === 'web') { if (!solicitarPermiso) return false; throw new ErrorVisible('Los avisos en el dispositivo se activan desde la app instalada.'); }
  const revision = revisionPreferencias;
  if (!solicitarPermiso && await SecureStore.getItemAsync(`push_optin_${usuarioId}`) !== 'true') return;
  if (!Device.isDevice) throw new ErrorVisible('Los avisos solo funcionan en un teléfono o tableta.');
  const projectId = proyectoExpo();
  if (!projectId || !avisosDisponibles()) throw new ErrorVisible('Los avisos en el dispositivo todavía no están disponibles. Consúltalos en Inicio.');
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Avisos escolares', importance: Notifications.AndroidImportance.DEFAULT });
  let permiso = await Notifications.getPermissionsAsync();
  if (permiso.status !== 'granted' && solicitarPermiso) permiso = await Notifications.requestPermissionsAsync();
  if (permiso.status !== 'granted') throw new ErrorVisible('El permiso de notificaciones está desactivado. Puedes habilitarlo desde los ajustes del dispositivo.');
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  if (revision !== revisionPreferencias) return false;
  const { data } = await api.post<{ habilitado: boolean }>('/notificaciones/push/dispositivos', { instalacionId: await instalacion(), token });
  if (revision !== revisionPreferencias) return false;
  await serializarPreferencia(async () => {
    if (revision === revisionPreferencias)
      await SecureStore.setItemAsync(`push_optin_${usuarioId}`, 'true');
  });
  return revision === revisionPreferencias && data.habilitado;
}
export async function desactivarPush(usuarioId: number) {
  revisionPreferencias++;
  const id = await SecureStore.getItemAsync(INSTALACION);
  if (id) await api.delete(`/notificaciones/push/dispositivos/${id}`);
  await serializarPreferencia(() => SecureStore.deleteItemAsync(`push_optin_${usuarioId}`));
  await Notifications.dismissAllNotificationsAsync();
}

/** La preferencia de avisos pertenece a la cuenta y se borra al cerrar su sesión. */
export async function limpiarPreferenciaPushLocal(usuarioId: number): Promise<void> {
  revisionPreferencias++;
  await serializarPreferencia(() => SecureStore.deleteItemAsync(`push_optin_${usuarioId}`));
}
