import { ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import { ConsentimientoInstitucionalService } from '../auth/consentimiento-institucional.service';
import { JwtUser } from './current-user.decorator';
import { rolesDeConsulta } from './politica-acceso';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly consentimiento: ConsentimientoInstitucionalService) { super(); }
  async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    const request = context.switchToHttp().getRequest<Request & { user: JwtUser }>();
    if (request.user.passwordChangeRequired && !['/api/auth/me', '/api/auth/cambiar-password', '/api/auth/logout'].includes(request.path)) {
      throw new ForbiddenException('Debes cambiar la contraseña temporal antes de continuar');
    }
    if (request.user.segundoFactorPendiente && !request.path.startsWith('/api/auth/segundo-factor') &&
        !['/api/auth/me', '/api/auth/cambiar-password', '/api/auth/logout', '/api/auth/actividad'].includes(request.path)) {
      throw new ForbiddenException('Activa la verificación en dos pasos antes de continuar');
    }
    if (request.user.roles.includes('ALUMNO') &&
        !['/api/auth/me', '/api/auth/cambiar-password', '/api/auth/logout', '/api/auth/actividad', '/api/auth/consentimiento'].includes(request.path) &&
        await this.consentimiento.pendiente(request.user)) {
      throw new ForbiddenException('CONSENTIMIENTO_INSTITUCIONAL_PENDIENTE');
    }
    // La cuenta propia (/auth) siempre se resuelve con los roles reales.
    if (request.method === 'GET' && !request.path.startsWith('/api/auth/')) {
      request.user.roles = rolesDeConsulta(request.user.roles);
    }
    return true;
  }
}
