import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { readdirSync } from 'fs';
import { join } from 'path';
import { esMaestroRestringido, puedeAdministrarAcademico, puedeAdministrarFinanzas, rolesDeConsulta } from './politica-acceso';
import { ROLES_KEY } from './roles.decorator';

type Clase = { prototype: Record<string, () => unknown> };
const raiz = join(__dirname, '..');
const controladores = readdirSync(raiz, { recursive: true, encoding: 'utf8' })
  .filter((archivo) => archivo.endsWith('.controller.ts'))
  .flatMap((archivo) => Object.values(jest.requireActual<Record<string, Clase>>(join(raiz, archivo))))
  .filter((clase) => Object(clase) === clase && Reflect.hasMetadata(PATH_METADATA, clase));

const rutas = controladores.flatMap((clase) => Object.getOwnPropertyNames(clase.prototype)
  .map((nombre) => clase.prototype[nombre])
  .filter((metodo) => typeof metodo === 'function' && Reflect.hasMetadata(METHOD_METADATA, metodo))
  .map((metodo) => ({
    metodo: RequestMethod[Reflect.getMetadata(METHOD_METADATA, metodo)],
    ruta: `${Reflect.getMetadata(PATH_METADATA, clase)}/${Reflect.getMetadata(PATH_METADATA, metodo)}`.replace(/\/{2,}/g, '/').replace(/^\/|\/$/g, ''),
    roles: (Reflect.getMetadata(ROLES_KEY, metodo) ?? Reflect.getMetadata(ROLES_KEY, clase)) as string[] | undefined,
  })));

describe('Matriz del rol DIRECTOR', () => {
  it('solo modifica boletas, egreso, titulación, resoluciones curriculares y funciones del personal', () => {
    const escrituras = rutas.filter((r) => r.metodo !== 'GET' && r.roles?.includes('DIRECTOR'))
      .map((r) => `${r.metodo} ${r.ruta}`).sort();
    expect(escrituras).toEqual([
      'PATCH academico/control-curricular/planes/:id/resoluciones/:resolucionId/revision',
      'PATCH titulacion/firmantes/:id/desactivar',
      'PATCH usuarios/:id/roles',
      'POST academico/control-curricular/planes/:id/alumnos/:alumnoId/revision',
      'POST boletas/inscripciones/:id/atencion',
      'POST expedientes-egreso/:matricula/documentos',
      'POST expedientes-egreso/:matricula/evidencias',
      'POST titulacion/expedientes',
      'POST titulacion/firmantes',
      'POST usuarios/promociones-alumno',
    ]);
  });

  it('consulta todo lo que consultan ADMINISTRATIVO y FINANZAS, sin lo exclusivo de SUPERADMIN', () => {
    const roles = rolesDeConsulta(['DIRECTOR']);
    const lecturas = rutas.filter((r) => r.metodo === 'GET' && r.roles);
    const permitidas = lecturas.filter((r) => r.roles!.some((rol) => roles.includes(rol))).map((r) => r.ruta);
    expect(permitidas).toEqual(expect.arrayContaining([
      'alumnos', 'docentes', 'academico/grupos', 'calificaciones/alumno/:id', 'finanzas/pagos', 'finanzas/adeudos', 'reportes/resumen',
    ]));
    for (const exclusiva of ['configuracion/bbva', 'usuarios/:id', 'seguimiento/respaldo', 'academico/mis-grupos', 'alumnos/me/perfil']) {
      expect(lecturas.map((r) => r.ruta)).toContain(exclusiva);
      expect(permitidas).not.toContain(exclusiva);
    }
  });

  it('no amplía otros roles ni concede gestión por el rol real', () => {
    for (const rol of ['ALUMNO', 'MAESTRO', 'FINANZAS', 'ADMINISTRATIVO']) expect(rolesDeConsulta([rol])).toEqual([rol]);
    expect(puedeAdministrarAcademico({ roles: ['DIRECTOR'] })).toBe(false);
    expect(puedeAdministrarFinanzas({ roles: ['DIRECTOR'] })).toBe(false);
    // Un director que también da clases solo modifica las suyas.
    expect(esMaestroRestringido({ roles: ['DIRECTOR', 'MAESTRO'] })).toBe(true);
  });
});
