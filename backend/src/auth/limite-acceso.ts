import { applyDecorators, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Throttle, ThrottlerOptions } from '@nestjs/throttler';

const LIMITA_CUENTA = 'limitaAccesoPorCuenta';
const MINUTO = 60_000;

/** Tope por cuenta e IP: frena la prueba de contraseñas sin bloquear a otras cuentas ni a la misma desde otra red. */
export const LIMITE_POR_CUENTA: ThrottlerOptions = {
  name: 'cuenta',
  limit: 5,
  ttl: MINUTO,
  skipIf: (contexto: ExecutionContext) => !Reflect.getMetadata(LIMITA_CUENTA, contexto.getHandler()),
  getTracker: (req) => {
    const email: unknown = req.body?.email;
    return `${req.ip}:${typeof email === 'string' ? email.trim().toLowerCase() : ''}`;
  },
};

/** Inicio de sesión: 5 intentos por cuenta y 60 por IP, porque una escuela comparte la misma salida a internet. */
export const LimiteAcceso = () => applyDecorators(
  SetMetadata(LIMITA_CUENTA, true),
  Throttle({ default: { limit: 60, ttl: MINUTO } }),
);
