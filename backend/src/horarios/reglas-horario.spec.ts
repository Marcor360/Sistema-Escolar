import { aHora, aMinutos, FORMATO_HORA, recursosEnChoque } from './reglas-horario';

describe('reglas de horario', () => {
  it('convierte horas a minutos y de vuelta', () => {
    for (const hora of ['00:00', '07:05', '13:30', '23:59']) expect(aHora(aMinutos(hora))).toBe(hora);
  });

  it('solo acepta horas de 24 horas con dos dígitos', () => {
    for (const hora of ['7:00', '24:00', '12:60', '12:00:00', '']) expect(FORMATO_HORA.test(hora)).toBe(false);
  });

  it('señala cada recurso compartido', () => {
    const clase = { grupoId: 1, docenteId: 2, salonId: 3 };
    expect(recursosEnChoque(clase, clase)).toEqual(['el grupo', 'el docente', 'el salón']);
    expect(recursosEnChoque(clase, { grupoId: 9, docenteId: 2, salonId: 8 })).toEqual(['el docente']);
  });

  it('no confunde docentes o salones sin asignar', () => {
    const pendiente = { docenteId: null, salonId: null };
    expect(recursosEnChoque({ grupoId: 1, ...pendiente }, { grupoId: 2, ...pendiente })).toEqual([]);
  });
});
