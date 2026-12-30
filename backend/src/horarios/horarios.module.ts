import { Module } from '@nestjs/common';
import { PlantelesModule } from '../planteles/planteles.module';
import { HorariosController } from './horarios.controller';
import { HorariosService } from './horarios.service';

@Module({ imports: [PlantelesModule], providers: [HorariosService], controllers: [HorariosController] })
export class HorariosModule {}
