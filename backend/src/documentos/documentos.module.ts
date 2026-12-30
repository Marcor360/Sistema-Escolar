import { Module } from '@nestjs/common';
import { ArchivosModule } from '../archivos/archivos.module';
import { ConfiguracionModule } from '../configuracion/configuracion.module';
import { PlantelesModule } from '../planteles/planteles.module';
import { DocumentosController, DocumentosPublicosController } from './documentos.controller';
import { DocumentosService } from './documentos.service';

@Module({
  imports: [ArchivosModule, ConfiguracionModule, PlantelesModule],
  providers: [DocumentosService],
  controllers: [DocumentosPublicosController, DocumentosController],
})
export class DocumentosModule {}
