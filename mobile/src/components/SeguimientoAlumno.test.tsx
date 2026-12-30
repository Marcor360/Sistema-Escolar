import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, expect, it, vi } from "vitest";
import { SeguimientoAlumno } from "./SeguimientoAlumno";
import { api } from "../api/client";
vi.mock("expo-crypto", () => ({
  randomUUID: () => "be678c57-bdd4-48ef-a461-4c43951f754c",
}));
vi.mock("../api/client", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  mensajeDeError: () => "Error de conexión",
}));
vi.mock("./Texto", () => ({ Text: "Text" }));
vi.mock("@react-navigation/native", () => ({ useFocusEffect: vi.fn(), useNavigation: vi.fn() }));
vi.mock("./IconoAlumno", () => ({ IconoAlumno: () => null }));
vi.mock("../screens/comunes", () => ({
  useBase: () => ({ botonAccesible: {}, tarjeta: {} }),
  Sello: ({ texto }: { texto: string }) => texto,
  ErrorCarga: ({ mensaje }: { mensaje: string }) => mensaje,
}));
vi.mock("react-native", () => ({
  ScrollView: "ScrollView",
  View: "View",
  Text: "Text",
  TextInput: "TextInput",
  TouchableOpacity: "TouchableOpacity",
  ActivityIndicator: "ActivityIndicator",
  Alert: { alert: vi.fn() },
}));
const montar = async (vista: "tramites" | "asistencias") => {
  await act(async () => { arbol = create(<SeguimientoAlumno vistaInicial={vista} />); });
};
const pulsar = async (etiqueta: string) => {
  await act(async () => arbol!.root.findByProps({ accessibilityLabel: etiqueta }).props.onPress());
};
const texto = () => JSON.stringify(arbol!.toJSON());
let arbol: ReactTestRenderer | undefined;
afterEach(async () => {
  if (arbol) await act(async () => arbol?.unmount());
  arbol = undefined;
  vi.resetAllMocks();
});
it("consulta las asistencias propias por mes, sin identificar alumnos y con totales", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-30T18:00:00Z"), toFake: ["Date"] });
  const registro = { id: 1, fecha: "2026-12-03", estado: "FALTA", grupo: "A", materia: "Matemáticas" };
  vi.mocked(api.get).mockResolvedValue({ data: { datos: [registro] } });
  await montar("asistencias");
  expect(api.get).toHaveBeenCalledOnce();
  expect(api.get).toHaveBeenCalledWith("/asistencias", { params: { desde: "2026-12-01", hasta: "2026-12-30", pagina: 1 } });
  expect(texto()).toContain("3 de diciembre de 2026");
  expect(arbol!.root.findByProps({ accessibilityLabel: "Mes siguiente" }).props.disabled).toBe(true);
  await pulsar("Mes anterior");
  expect(api.get).toHaveBeenLastCalledWith("/asistencias", { params: { desde: "2026-11-01", hasta: "2026-11-30", pagina: 1 } });
  vi.useRealTimers();
});
it("reúne todas las páginas del mes antes de mostrar totales", async () => {
  const lote = (cantidad: number, inicio: number) => Array.from({ length: cantidad }, (_, i) => (
    { id: inicio + i, fecha: "2026-12-03", estado: "PRESENTE", grupo: "A", materia: "Matemáticas" }));
  vi.mocked(api.get).mockResolvedValueOnce({ data: { datos: lote(100, 1) } }).mockResolvedValueOnce({ data: { datos: lote(5, 101) } });
  await montar("asistencias");
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(texto()).toContain('"105"');
});
it("muestra el avance dentro de la solicitud consultada", async () => {
  vi.mocked(api.get).mockImplementation(async (ruta) => ({ data: ruta.endsWith("/historial")
    ? [{ estado: "EN_REVISION", mensaje: "Preparamos tu constancia" }]
    : [{ id: 14, tipo: "CONSTANCIA", detalle: "Para beca", estado: "EN_REVISION", revision: 1 }] }));
  await montar("tramites");
  expect(texto()).not.toContain("Preparamos tu constancia");
  await pulsar("Ver avance del folio 14");
  expect(api.get).toHaveBeenLastCalledWith("/seguimiento/tramites/14/historial");
  expect(texto()).toContain("Preparamos tu constancia");
});
