import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListarAvisosDto } from './notificaciones.dto';

describe('ListarAvisosDto', () => {
  it('acepta filtros y paginación numérica', async () => {
    const dto = plainToInstance(ListarAvisosDto, { pagina: '2', porPagina: '15', estado: 'LEIDAS', tipo: 'FINANCIERA' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.pagina).toBe(2);
  });
  it.each([{ estado: 'AJENO' }, { tipo: 'INVALIDO' }, { pagina: 0 }, { porPagina: 101 }, { usuarioId: 1 }])('rechaza filtros inválidos o ajenos: %j', async (query) => {
    const dto = plainToInstance(ListarAvisosDto, query);
    expect(await validate(dto, { whitelist: true, forbidNonWhitelisted: true })).not.toHaveLength(0);
  });
});
