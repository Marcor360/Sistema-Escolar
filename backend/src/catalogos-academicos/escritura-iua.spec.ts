import { EntityManager } from 'typeorm';
import { insertarIua } from './escritura-iua';

describe('Escritura de tablas IUA sin metadata ORM',()=>{
  const fila={lote:'a'.repeat(64),archivo:"QA ' archivo.xlsx",fecha_carga:new Date('2026-01-01T00:00:00Z')};
  it.each(['mysql','mssql'] as const)('parametriza columnas, valores y lotes en %s',async motor=>{
    const query=jest.fn().mockResolvedValue(undefined);
    const m={connection:{options:{type:motor}},query} as unknown as EntityManager;
    await insertarIua(m,'sep_iua_v2_lotes',Array.from({length:101},()=>fila));
    expect(query).toHaveBeenCalledTimes(2);
    const [sql,params]=query.mock.calls[0];
    expect(sql).not.toContain(fila.archivo);
    expect(params).toHaveLength(300);
    expect(params.slice(0,3)).toEqual([fila.lote,fila.archivo,fila.fecha_carga]);
    expect(sql).toContain(motor==='mysql'?'(?,?,?)':'(@0,@1,@2)');
    expect(query.mock.calls[1][1]).toEqual([fila.lote,fila.archivo,fila.fecha_carga]);
  });
  it('rechaza filas con columnas incompletas antes de ejecutar SQL',async()=>{
    const query=jest.fn();
    const m={connection:{options:{type:'mysql'}},query} as unknown as EntityManager;
    await expect(insertarIua(m,'sep_iua_v2_lotes',[{lote:fila.lote}])).rejects.toThrow('Columnas');
    expect(query).not.toHaveBeenCalled();
  });
});
