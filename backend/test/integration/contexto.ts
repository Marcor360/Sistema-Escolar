import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
export interface ContextoIntegracion {
 app: NestExpressApplication; dataSource: DataSource; baseUrl: string; sufijo: string;
 plantelId: number;
otroPlantelId: number;
adminId: number;
finanzasId: number;
superadminId: number;
alumnoId: number;
alumnoUsuarioId: number;
grupoMateriaIdMaestro: number;
docenteFueraDeAlcanceId: number;
ordenId: number;
cargoWebhookId: number;
 archivoPrueba: string | undefined; passwords: Map<string,string>;
 api: (ruta: string, opciones?: { method?: string; token?: string; body?: unknown; headers?: Record<string,string> }) => Promise<{ response: Response; data: any }>;
 emitirToken: (email: string | null, dispositivoId?: string) => Promise<string>; emitirFinanzasB: () => Promise<string>;
}

/** Las cuentas de prueba entran sin segundo factor salvo en sus propios casos. */
export async function conSesion<T>(acceso: Promise<T>) {
  const resultado = await acceso;
  if (!('accessToken' in (resultado as object))) throw new Error('La cuenta de prueba exige segundo factor');
  return resultado as Extract<T, { accessToken: string }>;
}
