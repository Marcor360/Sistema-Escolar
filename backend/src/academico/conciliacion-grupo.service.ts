import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, In, Not } from 'typeorm';
import {
  BitacoraAcademica, DistribucionPeriodo, Grupo, GrupoMateria, Inscripcion, Materia, MateriaContexto, Plantel,
} from '../entities';
import { JwtUser } from '../common/current-user.decorator';
import { exigirGrupoConfigurable } from '../common/contexto-academico';
import { ScopeService } from '../planteles/scope.service';
import { validarContextoGrupo } from '../catalogos-academicos/contexto-grupo';
import { exigirGrupoCurricularIua } from '../catalogos-academicos/regla-iua';
import { esConflictoTransaccional, esConflictoUnico } from './conflictos';

export interface ConfirmacionGrupoVacio {
  revision: number;
  materiaIds: number[];
  confirmado: boolean;
  evidencia: string;
}

@Injectable()
export class ConciliacionGrupoService {
  constructor(private readonly ds: DataSource, private readonly scope: ScopeService) {}

  private async grupo(m: EntityManager, id: number, u: JwtUser) {
    if (u.portal === 'MOVIL' || !u.roles.some(r => ['ADMINISTRATIVO', 'SUPERADMIN'].includes(r)))
      throw new ForbiddenException('Operación reservada a Control Escolar');
    const grupo = await m.findOneBy(Grupo, { id, tipo: 'REGULAR' });
    if (!grupo) throw new NotFoundException('Grupo regular no encontrado');
    await this.scope.validarGestion(u, grupo.plantelId, m);
    exigirGrupoConfigurable(grupo);
    return grupo;
  }

  private async diagnostico(m: EntityManager, grupo: Grupo) {
    if (!grupo.periodoAcademicoId) throw new ConflictException('El grupo no tiene periodo académico vinculado');
    if (await m.existsBy(GrupoMateria, { grupoId: grupo.id }))
      throw new ConflictException('El grupo ya tiene materias; concilia las asignaciones existentes individualmente');
    if (await m.existsBy(Inscripcion, { grupoId: grupo.id, estatus: Not('ACTIVA') }))
      throw new ConflictException('El grupo tiene inscripciones históricas o bajas; requiere revisión documental');
    const copia = await m.findOneBy(DistribucionPeriodo, { periodoAcademicoId: grupo.periodoAcademicoId });
    if (!copia) throw new ConflictException('No existe copia curricular conservada del periodo; no se puede inferir la distribución');
    const ids = [...new Set(copia.materias.filter(f => f.tipo === 'OBLIGATORIA').map(f => f.materiaId))].sort((a,b) => a-b);
    if (!ids.length) throw new ConflictException('El periodo no tiene materias obligatorias documentadas');
    const materias = await m.find(Materia, {
      where: { id: In(ids), activo: true }, select: { id: true, clave: true, nombre: true }, order: { id: 'ASC' },
    });
    if (materias.length !== ids.length || await m.countBy(MateriaContexto, {
      periodoAcademicoId: grupo.periodoAcademicoId, materiaId: In(ids), activo: true,
    }) !== ids.length) throw new ConflictException('Existen materias o contextos inactivos; concilia el periodo antes de continuar');
    return { revision: copia.revision, materias, inscritos: await m.countBy(Inscripcion, { grupoId: grupo.id, estatus: 'ACTIVA' }) };
  }

  async preview(id: number, u: JwtUser) {
    const grupo = await this.grupo(this.ds.manager, id, u);
    return this.diagnostico(this.ds.manager, grupo);
  }

  async confirmar(id: number, d: ConfirmacionGrupoVacio, u: JwtUser) {
    const inicial = await this.grupo(this.ds.manager, id, u);
    if (!d.confirmado || d.evidencia.trim().length < 8) throw new ConflictException('Confirma la operación e indica evidencia institucional');
    try {
      return await this.ds.transaction(async m => {
        const plantel = await m.findOne(Plantel, { where: { id: inicial.plantelId }, lock: { mode: 'pessimistic_write' } });
        const bloqueado = await m.findOne(Grupo, { where: { id }, loadEagerRelations: false, lock: { mode: 'pessimistic_write' } });
        if (!plantel?.activo || !bloqueado || bloqueado.plantelId !== inicial.plantelId)
          throw new ConflictException('El grupo cambió; vuelve a consultar');
        const grupo = await this.grupo(m, id, u);
        await validarContextoGrupo(m, grupo);
        const plan = await this.diagnostico(m, grupo);
        const ids = plan.materias.map(f => f.id);
        const esperadas = [...d.materiaIds].sort((a,b) => a-b);
        if (d.revision !== plan.revision || ids.length !== esperadas.length || ids.some((f,i) => f !== esperadas[i]))
          throw new ConflictException('La revisión o las materias cambiaron; vuelve a consultar');
        await m.getRepository(GrupoMateria).save(ids.map(materiaId => ({ grupoId: id, materiaId, docenteId: null })), { chunk: 100 });
        await exigirGrupoCurricularIua(m, grupo);
        await m.insert(BitacoraAcademica, {
          plantelId: grupo.plantelId, usuarioId: u.sub, entidadId: id, accion: 'GRUPO_MATERIAS_CONCILIADAS',
          detalle: ('Revisión ' + plan.revision + '; materias ' + ids.length + '; ' + d.evidencia.trim()).slice(0,500), fecha: new Date(),
        });
        return { agregadas: ids.length, revision: plan.revision };
      });
    } catch (error) {
      if (esConflictoUnico(error) || esConflictoTransaccional(error))
        throw new ConflictException('El grupo cambió al mismo tiempo; vuelve a consultar');
      throw error;
    }
  }
}
