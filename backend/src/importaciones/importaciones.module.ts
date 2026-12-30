import { Module } from '@nestjs/common';
import { PreviewLimpiezaService } from './preview-limpieza.service';
import { FinanzasModule } from '../finanzas/finanzas.module';
import { PlantelesModule } from '../planteles/planteles.module';
import { ImportacionesController } from './importaciones.controller';
import { ImportacionesService } from './importaciones.service';
@Module({ imports: [PlantelesModule, FinanzasModule], controllers: [ImportacionesController], providers: [ImportacionesService, PreviewLimpiezaService] })
export class ImportacionesModule {}
