import { expect, it } from "vitest";
import { fechaEscolar, fechaHoraEscolar, plazoEntrega } from "./fecha-evento";
it("el evento conserva el día y la hora escolar aunque el instante esté en UTC", () => {
  const texto = fechaHoraEscolar("2026-10-15T02:00:00Z");
  expect(texto).toMatch(/14/);
  expect(texto).toMatch(/08:00|8:00/);
});
it("una fecha sin hora conserva el día en cualquier zona", () => {
  expect(fechaEscolar("2026-11-20")).toBe("20 de noviembre de 2026");
  expect(fechaEscolar("2026-11-20T06:00:00.000Z")).toBe("20 de noviembre de 2026");
  expect(fechaEscolar("sin fecha")).toBe("sin fecha");
});
it("el plazo se calcula con el día de la escuela, no con el día UTC", () => {
  const ahora = Date.parse("2026-12-30T18:00:00Z");
  expect(plazoEntrega("2026-12-31T05:00:00Z", ahora).texto).toMatch(/^Vence hoy/);
  expect(plazoEntrega("2027-01-01T05:00:00Z", ahora).texto).toMatch(/^Vence mañana/);
  expect(plazoEntrega("2027-01-05T18:00:00Z", ahora).texto).toMatch(/^Vence: /);
  expect(plazoEntrega("2026-12-29T18:00:00Z", ahora)).toMatchObject({ vencido: true });
  expect(plazoEntrega(null, ahora)).toEqual({ texto: "Sin fecha límite", vencido: false });
});
