import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface JwtUser {
  sub: number;        // usuario.id
  email: string;
  nombre: string;
  roles: string[];
  portal?: 'WEB' | 'MOVIL';
  ver?: number;
  sid?: string;
  kind?: 'ACCESS';
  passwordChangeRequired?: boolean;
  /** Su rol exige verificación en dos pasos y todavía no la activa. */
  segundoFactorPendiente?: boolean;
}

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): JwtUser => ctx.switchToHttp().getRequest().user,
);
