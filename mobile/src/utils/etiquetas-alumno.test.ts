import { expect, it } from "vitest";
import { etiquetaAlumno, etiquetaParcial, etiquetaTamano } from "./etiquetas-alumno";

it.each([
  ["TARDE", "Entregada tarde"],
  ["PARCIAL", "Pago parcial"],
  ["TRANSFERENCIA", "Transferencia"],
  ["EN_CURSO", "En curso"],
  ["Transferencia bancaria", "Transferencia bancaria"],
])("muestra %s como %s", (valor, esperado) => {
  expect(etiquetaAlumno(valor)).toBe(esperado);
});

it("el periodo cero es la evaluación final", () => {
  expect(etiquetaParcial(0)).toBe("Final");
  expect(etiquetaParcial(2)).toBe("Parcial 2");
});

it("los archivos grandes se expresan en MB", () => {
  expect(etiquetaTamano(320)).toBe("320 KB");
  expect(etiquetaTamano(2310)).toBe("2.3 MB");
});
