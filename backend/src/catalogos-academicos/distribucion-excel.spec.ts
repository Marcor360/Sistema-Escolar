import { plantillaDistribucion, leerDistribucion } from './distribucion-excel';
import * as ExcelJS from 'exceljs';
const catalogo=[{id:1,clave:'001',nombre:'Materia'}];
const plan={revision:2,duracion:1,modalidad:'Escolarizada',periodicidad:'SEMESTRAL',fuente:'Plan autorizado',materias:[{materiaId:1,periodo:1,tipo:'OBLIGATORIA' as const,creditos:0,horas:40,requisitos:[]}]};
describe('Distribución Excel',()=>{
  it('conserva cero explícito y claves de texto',async()=>{
    const bytes=await plantillaDistribucion(8,plan,catalogo);
    const r=await leerDistribucion(bytes,'plan.xlsx',8);
    expect(r.dto.materias[0].creditos).toBe(0);expect(r.referencias[0].clave).toBe('001');expect(r.dto.revision).toBe(2);
    await expect(leerDistribucion(bytes,'plan.xlsx',9)).rejects.toThrow('otra carrera');
  });
  it('rechaza créditos vacíos y fórmulas',async()=>{
    const bytes=await plantillaDistribucion(8,plan,catalogo),libro=new ExcelJS.Workbook();
    await libro.xlsx.load(bytes as unknown as Parameters<typeof libro.xlsx.load>[0]);
    const c=libro.getWorksheet('Materias')!.getCell('F2');
    c.value=null;
    await expect(leerDistribucion(Buffer.from(await libro.xlsx.writeBuffer()),'plan.xlsx',8)).rejects.toThrow();
    c.value={formula:'1+1',result:2};
    await expect(leerDistribucion(Buffer.from(await libro.xlsx.writeBuffer()),'plan.xlsx',8)).rejects.toThrow();
  });
});
