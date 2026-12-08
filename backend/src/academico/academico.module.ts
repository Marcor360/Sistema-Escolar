import { ConciliacionGrupoService } from './conciliacion-grupo.service';
import { ConciliacionGrupoController } from './conciliacion-grupo.controller';
import { AvanceIuaController } from '../catalogos-academicos/avance-iua.controller';
import { ControlCurricularController } from '../catalogos-academicos/control-curricular.controller';
import { ControlCurricularService } from '../catalogos-academicos/control-curricular.service';
import { DistribucionService } from '../catalogos-academicos/distribucion.service';
import { InstitucionalIuaController } from '../importaciones/institucional-iua.controller';
import { InstitucionalIuaService } from '../importaciones/institucional-iua.service';
import { PublicacionIuaService } from '../catalogos-academicos/publicacion-iua.service';
import { PublicacionIuaController } from '../catalogos-academicos/publicacion-iua.controller';
import { ReferenciaIuaController } from '../catalogos-academicos/referencia-iua.controller';
import { ReferenciaIuaService } from '../catalogos-academicos/referencia-iua.service';
import { CicloFichaService } from './ciclo-ficha.service';
import { MateriaContextosController } from './materia-contextos.controller';
import { MateriaContextosService } from './materia-contextos.service';
import { AgrupacionRegularService } from './agrupacion-regular.service';
import { ProgramasEspecialesController } from '../programas-especiales/programas.controller';
import { ProgramasEspecialesService } from '../programas-especiales/programas.service';
import { CatalogosAcademicosController } from '../catalogos-academicos/catalogos.controller';
import { CatalogosAcademicosService } from '../catalogos-academicos/catalogos.service';
import { MateriasService } from './materias.service';
import { GruposService } from './grupos.service';
import { InscripcionesService } from './inscripciones.service';
import { PromocionService } from './promocion.service';
import { CiclosService } from './ciclos.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CicloEscolar } from '../entities/ciclo-escolar.entity';
import { Materia } from '../entities/materia.entity';
import { Grupo } from '../entities/grupo.entity';
import { GrupoMateria } from '../entities/grupo-materia.entity';
import { Inscripcion } from '../entities/inscripcion.entity';
import { Alumno } from '../entities/alumno.entity';
import { Calificacion } from '../entities/calificacion.entity';
import { Actividad } from '../entities/actividad.entity';
import { Material } from '../entities/material.entity';
import { UsuarioPlantel } from '../entities/usuario-plantel.entity';
import { AcademicoService } from './academico.service';
import { AcademicoController } from './academico.controller';
import { DocentesModule } from '../docentes/docentes.module';
import { PlantelesModule } from '../planteles/planteles.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CicloEscolar, Materia, Grupo, GrupoMateria, Inscripcion, Alumno, Calificacion, Actividad, Material,
      UsuarioPlantel,
    ]),
    DocentesModule,
    PlantelesModule,
  ],
  providers: [ConciliacionGrupoService, ControlCurricularService, DistribucionService, InstitucionalIuaService, PublicacionIuaService, ReferenciaIuaService, CicloFichaService, MateriaContextosService, AgrupacionRegularService, ProgramasEspecialesService, CatalogosAcademicosService, AcademicoService, CiclosService, PromocionService, MateriasService, GruposService, InscripcionesService],
  controllers: [ConciliacionGrupoController, AvanceIuaController, ControlCurricularController, InstitucionalIuaController, PublicacionIuaController, ReferenciaIuaController, MateriaContextosController, ProgramasEspecialesController, CatalogosAcademicosController, AcademicoController],
  exports: [AcademicoService, AgrupacionRegularService],
})
export class AcademicoModule {}
