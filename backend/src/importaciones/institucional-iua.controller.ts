import { BadRequestException, Body, Controller, Get, Post, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { IsString, Matches } from 'class-validator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { CurrentUser, JwtUser } from '../common/current-user.decorator';
import { plantillaIua } from './institucional-iua.formato';
import { InstitucionalIuaService } from './institucional-iua.service';
class ConfirmarIuaDto{
  @IsString() @Matches(/^[a-f0-9]{64}$/) lote!:string;
  @IsString() @Matches(/^\d{13}$/) vence!:string;
  @IsString() @Matches(/^[a-f0-9]{64}$/) token!:string;
  @IsString() @Matches(/^true$/) confirmado!:string;
}
const archivo={type:'string',format:'binary'};
@ApiTags('importaciones-iua') @ApiBearerAuth() @UseGuards(JwtAuthGuard,RolesGuard) @Roles('SUPERADMIN')
@Controller('importaciones/iua')
export class InstitucionalIuaController{
  constructor(private readonly service:InstitucionalIuaService){}
  @Get('plantilla') @ApiOperation({summary:'Descargar plantilla institucional de diez hojas'})
  async plantilla(@Res() res:Response){
    res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition','attachment; filename="plantilla_iua.xlsx"');
    res.send(Buffer.from(await plantillaIua().xlsx.writeBuffer()));
  }
  @Post('preview') @ApiOperation({summary:'Validar XLSX sin escribir registros'}) @ApiConsumes('multipart/form-data') @ApiBody({schema:{type:'object',required:['archivo'],properties:{archivo}}})
  @UseInterceptors(FileInterceptor('archivo',{limits:{fileSize:5*1024*1024,files:1,fields:0}}))
  preview(@UploadedFile() f:Express.Multer.File,@CurrentUser() u:JwtUser){if(!f?.buffer)throw new BadRequestException('Adjunta el XLSX');return this.service.preview(f.buffer,f.originalname,u);}
  @Post('confirmar') @ApiOperation({summary:'Confirmar la carga de referencia, no publicar carreras'}) @ApiConsumes('multipart/form-data') @ApiBody({schema:{type:'object',required:['archivo','lote','vence','token','confirmado'],properties:{archivo,lote:{type:'string'},vence:{type:'string'},token:{type:'string'},confirmado:{type:'string'}}}})
  @UseInterceptors(FileInterceptor('archivo',{limits:{fileSize:5*1024*1024,files:1,fields:4,fieldSize:1024}}))
  confirmar(@UploadedFile() f:Express.Multer.File,@Body() d:ConfirmarIuaDto,@CurrentUser() u:JwtUser){if(!f?.buffer)throw new BadRequestException('Adjunta el mismo XLSX');return this.service.confirmar(f.buffer,f.originalname,d.lote,d.vence,d.token,d.confirmado,u);}
}
