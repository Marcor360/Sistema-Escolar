import { Controller, Get, Param, ParseIntPipe, Query, UseGuards, NotFoundException, Header } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { CurrentUser, JwtUser } from '../common/current-user.decorator';
import { PaginacionDto } from '../common/paginacion.dto';
import { ListarMateriasDto } from '../academico/listar-materias.dto';
import { ScopeService } from '../planteles/scope.service';
import { Alumno, CarreraPlan, Inscripcion } from '../entities';
import { avanceIua } from './avance-iua';

@ApiTags('avance-curricular-iua') @ApiBearerAuth() @UseGuards(JwtAuthGuard,RolesGuard) @Roles('ADMINISTRATIVO','DIRECTOR','SUPERADMIN')
@Controller('academico/curricular/alumnos')
export class AvanceIuaController{
  constructor(private readonly ds:DataSource,private readonly scope:ScopeService){}
  private async alumno(id:number,u:JwtUser){
    const a=await this.ds.getRepository(Alumno).findOneBy({id});if(!a)throw new NotFoundException('Alumno no encontrado');
    await this.scope.validarGestion(u,a.plantelId);return a;
  }
  @Get(':id/planes') @Header('Cache-Control','private, no-store') @ApiOperation({summary:'Listar planes publicados presentes en el historial autorizado del alumno'})
  async planes(@Param('id',ParseIntPipe) id:number,@Query() q:ListarMateriasDto,@CurrentUser() u:JwtUser){
    await this.alumno(id,u);const ids=await this.scope.resolverFiltro(u);
    const qb=this.ds.getRepository(CarreraPlan).createQueryBuilder('c').innerJoin('sep_iua_publicaciones','pub','pub.carrera_id=c.id')
      .where('EXISTS (SELECT 1 FROM inscripciones i INNER JOIN grupos g ON g.id=i.grupo_id WHERE i.alumno_id=:id AND g.carrera_id=c.id AND g.plantel_id=c.plantel_id)',{id});
    if(ids!==null)qb.andWhere('c.plantel_id IN (:...ids)',{ids});
    if(q.buscar?.trim()){
      const buscar='%'+q.buscar.trim().toLowerCase().replace(/[!%_[]/g,c=>'!'+c)+'%';
      qb.andWhere('(LOWER(c.nombre) LIKE :buscar ESCAPE \'!\' OR LOWER(c.clave) LIKE :buscar ESCAPE \'!\')',{buscar});
    }
    const [datos,total]=await qb.orderBy('c.id','ASC').skip((q.pagina-1)*q.porPagina).take(q.porPagina).getManyAndCount();
    return {datos:datos.map(c=>({id:c.id,nombre:c.nombre,version:c.versionPlan})),total,pagina:q.pagina,porPagina:q.porPagina};
  }
  @Get(':id/planes/:carreraId') @Header('Cache-Control','private, no-store') @ApiOperation({summary:'Avance por asignatura de un plan publicado; no sustituye certificación'})
  async avance(@Param('id',ParseIntPipe) id:number,@Param('carreraId',ParseIntPipe) carreraId:number,@Query() q:PaginacionDto,@CurrentUser() u:JwtUser){
    await this.alumno(id,u);
    const plan=await this.ds.getRepository(CarreraPlan).findOneBy({id:carreraId});
    if(!plan)throw new NotFoundException('Plan no encontrado');
    await this.scope.validarGestion(u,plan.plantelId);
    if(!await this.ds.getRepository(Inscripcion).existsBy({alumnoId:id,grupo:{carreraId,plantelId:plan.plantelId}}))throw new NotFoundException('El plan no pertenece al historial autorizado del alumno');
    const avance=await avanceIua(this.ds.manager,id,carreraId);if(!avance)throw new NotFoundException('El plan no tiene referencia oficial publicada');
    const inicio=(q.pagina-1)*q.porPagina;
    return {...avance,datos:avance.datos.slice(inicio,inicio+q.porPagina),pagina:q.pagina,porPagina:q.porPagina};
  }
}
