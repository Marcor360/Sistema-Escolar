import logoIua from "../../assets/iua/logo.png";
import { BandejaAvisos } from '../components/BandejaAvisos';
import { AvancePlan } from '../components/AvancePlan';
import { PendientesBoletas } from '../components/PendientesBoletas';
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
import { PendientesAlumno } from "../components/PendientesAlumno";
vi.mock("expo-crypto", () => ({
  randomUUID: () => "be678c57-bdd4-48ef-a461-4c43951f754c",
}));
import { configurarCacheAcademica } from "../api/cache-academica";
import Inicio from "./Inicio";
import ActivarCuenta from "./ActivarCuenta";
import Calificaciones from "./Calificaciones";
import React, { useEffect, type ReactElement, type ReactNode } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Login from "./Login";
import CambioInicial from "./CambioPasswordInicial";
import Tareas from "./Tareas";
import EstadoCuenta from "./EstadoCuenta";
import Perfil from "./Perfil";
import { api } from "../api/client";
import { avisosDisponibles } from "../push";
import {
  Alert,
  Image,
  AppState,
  Linking,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import * as DocumentPicker from "expo-document-picker";
const sesion = vi.hoisted(() => ({
  sub: 1 as number | null,
  navegar: vi.fn(),
  iniciar: vi.fn(),
  cerrar: vi.fn(),
  finalizarSesionLocal: vi.fn(),
}));
vi.mock("../sesion", () => ({
  useSesion: () => ({
    sesion: { sub: sesion.sub, nombre: "Alumno", email: "a@e.test" },
    ...sesion,
  }),
}));
vi.mock("../api/client", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
  archivosBase: "https://e.test",
  mensajeDeError: () => "No se pudo completar",
}));
const marcaPrueba = vi.hoisted(() => ({
      nombreInstitucion: "Escuela",
      nombreCorto: "E",
      logoUrl: null as string | null,
      logoAlumnoUrl: null as string | null,
      colorPrimario: "#14343B",
      colorAcento: "#C79A3C",
}));
vi.mock("../marca", () => ({
  useMarca: () => ({ marca: marcaPrueba }),
}));
vi.mock("../push", () => ({ avisosDisponibles: vi.fn(() => true), activarPush: vi.fn(), desactivarPush: vi.fn() }));
vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
  canUseBiometricAuthentication: vi.fn(() => false),
}));
vi.mock("expo-document-picker", () => ({ getDocumentAsync: vi.fn() }));
vi.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: sesion.navegar }),
  useFocusEffect: (efecto: () => void | (() => void)) =>
    useEffect(efecto, [efecto]),
}));
vi.mock("../components/Texto", () => ({ Text: "Text" }));
vi.mock("react-native", async () => {
  const { createElement } = await import("react");
  return {
    useWindowDimensions: () => ({
      width: 390,
      height: 844,
      fontScale: 1,
      scale: 1,
    }),
    View: "View",
    Text: "Text",
    Image: "Image",
    TextInput: "TextInput",
    ScrollView: "ScrollView",
    KeyboardAvoidingView: "KeyboardAvoidingView",
    TouchableOpacity: "TouchableOpacity",
    Pressable: "Pressable",
    ActivityIndicator: "ActivityIndicator",
    AppState: { addEventListener: vi.fn(() => ({ remove: vi.fn() })) },
    RefreshControl: "RefreshControl",
    Platform: { OS: "android" },
    Alert: { alert: vi.fn() },
    Linking: { openURL: vi.fn() },
    StyleSheet: { create: (s: unknown) => s },
    FlatList: ({
      data,
      renderItem,
      ListEmptyComponent,
      ListHeaderComponent,
    }: {
      data: unknown[];
      renderItem: (args: { item: unknown }) => ReactNode;
      ListEmptyComponent: ReactNode;
      ListHeaderComponent: ReactNode;
    }) =>
      createElement(
        "FlatList",
        null,
        ListHeaderComponent,
        data.length
          ? data.map((item, i) =>
              createElement(React.Fragment, { key: i }, renderItem({ item })),
            )
          : ListEmptyComponent,
      ),
  };
});
let vista: ReactTestRenderer;
beforeEach(() => {
  marcaPrueba.logoUrl = null;
  marcaPrueba.logoAlumnoUrl = null;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  sesion.sub = 1;
  configurarCacheAcademica(1);
  vi.mocked(api.get).mockImplementation(async (ruta) => ({
    data:
      ruta === "/calificaciones/mias/listado" ? { datos: [], total: 0 } : [],
  }));
  vi.mocked(api.post).mockResolvedValue({ data: {} });
  sesion.iniciar.mockResolvedValue(undefined);
  sesion.cerrar.mockResolvedValue(undefined);
  sesion.finalizarSesionLocal.mockResolvedValue(undefined);
});
afterEach(async () => {
  if (vista) await act(async () => vista.unmount());
  configurarCacheAcademica(null);
  vi.unstubAllGlobals();
});
const montar = async (nodo: ReactElement) => {
  await act(async () => {
    vista = create(nodo);
  });
};
const escribir = async (label: string, value: string) => {
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: label })
      .props.onChangeText(value),
  );
};
const texto = () => JSON.stringify(vista.toJSON());
it("login conserva la preferencia del logo alumno y el fallback institucional al integrar los controles de contraseña", async () => {
  marcaPrueba.logoUrl = '/uploads/institucional.webp';
  marcaPrueba.logoAlumnoUrl = '/uploads/alumno.webp';
  await montar(<Login />);
  expect(vista.root.findByType(Image).props.source.uri).toBe('https://e.test/uploads/alumno.webp');
  marcaPrueba.logoAlumnoUrl = null;
  await act(async () => vista.update(<Login />));
  expect(vista.root.findByType(Image).props.source.uri).toBe('https://e.test/uploads/institucional.webp');
});
it("login bloquea doble toque incluso antes de renderizar el estado", async () => {
  let resolver!: () => void;
  sesion.iniciar.mockReturnValue(
    new Promise<void>((r) => {
      resolver = r;
    }),
  );
  await montar(<Login />);
  await escribir("Correo institucional", " a@e.test ");
  await escribir("Contraseña", "secreto");
  const boton = vista.root.findByProps({ accessibilityLabel: "Entrar" });
  let primera!: Promise<void>;
  await act(async () => {
    primera = boton.props.onPress();
    void boton.props.onPress();
  });
  expect(sesion.iniciar).toHaveBeenCalledOnce();
  expect(sesion.iniciar).toHaveBeenCalledWith("a@e.test", "secreto");
  await act(async () => {
    resolver();
    await primera;
  });
});
it("login oculta la contraseña inicialmente y permite verla sin cambiar el valor", async () => {
  await montar(<Login />);
  await escribir("Contraseña", "secreto");
  const input = () => vista.root.findAllByType(TextInput).find(
    node => node.props.accessibilityLabel === "Contraseña",
  )!;
  expect(
    input().props.secureTextEntry,
  ).toBe(true);
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Mostrar contraseña" })
      .props.onPress(),
  );
  expect(
    input().props.secureTextEntry,
  ).toBe(false);
  expect(
    input().props.value,
  ).toBe("secreto");
});
it("cambio inicial no envía contraseñas distintas y permite corregir", async () => {
  const guardar = vi.fn().mockResolvedValue(undefined);
  await montar(<CambioInicial guardar={guardar} />);
  await escribir("Contraseña temporal", "temporal");
  await escribir("Nueva contraseña", "nuevaclave");
  await escribir("Confirmar nueva contraseña", "diferente");
  await act(async () =>
    vista.root
      .findByProps({
        accessibilityLabel: "Cambiar contraseña y volver a ingresar",
      })
      .props.onPress(),
  );
  expect(guardar).not.toHaveBeenCalled();
  expect(texto()).toContain("sin diferencias");
  await escribir("Confirmar nueva contraseña", "nuevaclave");
  await act(async () =>
    vista.root
      .findByProps({
        accessibilityLabel: "Cambiar contraseña y volver a ingresar",
      })
      .props.onPress(),
  );
  expect(guardar).toHaveBeenCalledWith("temporal", "nuevaclave");
});
it("reemplazar entrega requiere confirmación antes de abrir selector", async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      datos: [
        {
          id: 1,
          titulo: "Ensayo",
          tipo: "TAREA",
          parcial: 1,
          fechaEntrega: null,
          entrega: { estatus: "ENTREGADA", calificacion: null },
        },
      ],
      total: 1,
    },
  });
  await montar(<Tareas />);
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Reemplazar entrega: Ensayo" })
      .props.onPress(),
  );
  expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledWith(
    "Reemplazar entrega",
    expect.any(String),
    expect.any(Array),
  );
});
it("pago requiere confirmación antes de crear orden", async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      saldoTotal: 100,
      cargos: [
        {
          id: 1,
          descripcion: "Colegiatura",
          fechaVencimiento: null,
          estatus: "PENDIENTE",
          total: 100,
          pagado: 0,
          saldo: 100,
        },
      ],
      pagos: [],
    },
  });
  await montar(<EstadoCuenta />);
  const boton = vista.root.findByProps({ accessibilityLabel: "Pagar Colegiatura en línea. Saldo $100.00" });
  await act(async () => boton.props.onPress());
  expect(api.post).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledWith(
    "Confirmar pago en línea",
    expect.any(String),
    expect.any(Array),
  );
});
const abrirSeccion = (nombre: string) => act(async () =>
  vista.root.findByProps({ accessibilityLabel: nombre }).props.onPress());
it("solicita eliminar la cuenta solo tras confirmar y muestra el folio", async () => {
  vi.mocked(api.post).mockResolvedValue({ data: { id: 7 } });
  await montar(<Perfil />);
  await abrirSeccion("Seguridad");
  await abrirSeccion("Solicitar eliminación de cuenta");
  expect(api.post).not.toHaveBeenCalled();
  const enviar = vi.mocked(Alert.alert).mock.calls.at(-1)?.[2]?.find(b => b.text === "Enviar solicitud");
  await act(async () => { enviar?.onPress?.(); enviar?.onPress?.(); });
  expect(api.post).toHaveBeenCalledOnce();
  expect(api.post).toHaveBeenCalledWith("/seguimiento/tramites", expect.objectContaining({ tipo: "ELIMINACION_CUENTA" }));
  expect(texto()).toContain("folio #7");
});
it("muestra el aviso de privacidad aunque la marca no tenga enlaces configurados", async () => {
  await montar(<Perfil />);
  await abrirSeccion("Seguridad");
  vi.mocked(Linking.openURL).mockResolvedValue(true);
  await abrirSeccion("Aviso de privacidad");
  expect(Linking.openURL).toHaveBeenCalledWith("https://iua.edu.mx/aviso-de-privacidad");
  expect(texto()).not.toContain("Reglamento");
});
it("oculta los botones de avisos cuando la app no tiene configuradas las notificaciones", async () => {
  vi.mocked(avisosDisponibles).mockReturnValueOnce(false);
  await montar(<Perfil />);
  await abrirSeccion("Preferencias");
  expect(texto()).toContain("Consúltalos en Inicio");
  expect(texto()).not.toContain("Activar avisos en este dispositivo");
});
it("perfil no cambia contraseña sin confirmación coincidente", async () => {
  await montar(<Perfil />);
  await abrirSeccion("Seguridad");
  await escribir("Contraseña actual", "actual");
  await escribir("Nueva contraseña, mínimo 8 caracteres", "nuevaclave");
  const boton = vista.root.findByProps({
    accessibilityLabel: "Actualizar contraseña",
  });
  await act(async () => boton.props.onPress());
  expect(api.post).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledWith(
    "Revisa la contraseña",
    expect.stringContaining("coincidir"),
  );
});
it("cerrar sesión requiere confirmación", async () => {
  await montar(<Perfil />);
  const botones = vista.root.findAllByType(TouchableOpacity);
  await act(async () => botones[botones.length - 1].props.onPress());
  expect(sesion.cerrar).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledWith(
    "Cerrar sesión",
    expect.any(String),
    expect.any(Array),
  );
});
it("seleccionar un reemplazo y cancelar su confirmación conserva la entrega", async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      datos: [
        {
          id: 1,
          titulo: "Ensayo",
          tipo: "TAREA",
          parcial: 1,
          fechaEntrega: null,
          entrega: { estatus: "ENTREGADA", calificacion: null },
        },
      ],
      total: 1,
    },
  });
  vi.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
    canceled: false,
    assets: [{name: "ensayo.pdf", uri: "file:///ensayo.pdf", size: 100, lastModified: 0}],
  });
  await montar(<Tareas />);
  await act(async () => vista.root.findByProps({ accessibilityLabel: "Cargar archivo: Ensayo" }).props.onPress());
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Reemplazar entrega: Ensayo" })
      .props.onPress(),
  );
  const botones = vi.mocked(Alert.alert).mock.calls.at(-1)?.[2];
  expect(botones?.some(b => b.text === "Reemplazar archivo")).toBe(true);
  expect(botones?.some(b => b.text === "Cancelar")).toBe(true);
  expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledOnce();
  expect(api.post).not.toHaveBeenCalled();
});
it("confirmar pago crea orden pero no abre enlace inseguro", async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      saldoTotal: 100,
      cargos: [
        {
          id: 1,
          descripcion: "Colegiatura",
          fechaVencimiento: null,
          estatus: "PENDIENTE",
          total: 100,
          pagado: 0,
          saldo: 100,
        },
      ],
      pagos: [],
    },
  });
  vi.mocked(api.post).mockResolvedValue({
    data: { urlPago: "http://inseguro.test/pago" },
  });
  await montar(<EstadoCuenta />);
  await act(async () =>
    vista.root.findByProps({ accessibilityLabel: "Pagar Colegiatura en línea. Saldo $100.00" }).props.onPress(),
  );
  const botones = vi.mocked(Alert.alert).mock.calls.at(-1)?.[2];
  await act(async () =>
    botones?.find((b) => b.text === "Continuar")?.onPress?.(),
  );
  expect(api.post).toHaveBeenCalledWith("/finanzas/ordenes", { cargoId: 1 });
  expect(Alert.alert).toHaveBeenCalledWith(
    "Enlace de pago no seguro",
    expect.any(String),
  );
});
it("confirmar cierre evita envíos simultáneos", async () => {
  let resolver!: () => void;
  sesion.cerrar.mockReturnValue(
    new Promise<void>((r) => {
      resolver = r;
    }),
  );
  await montar(<Perfil />);
  const botones = vista.root.findAllByType(TouchableOpacity);
  await act(async () => botones[botones.length - 1].props.onPress());
  const confirmar = vi
    .mocked(Alert.alert)
    .mock.calls.at(-1)?.[2]
    ?.find((b) => b.text === "Cerrar sesión")?.onPress;
  await act(async () => {
    confirmar?.();
    confirmar?.();
  });
  expect(sesion.cerrar).toHaveBeenCalledOnce();
  await act(async () => resolver());
});
it("no envía archivo si el selector termina después de desmontar la pantalla", async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      datos: [
        {
          id: 1,
          titulo: "Ensayo",
          tipo: "TAREA",
          parcial: 1,
          fechaEntrega: null,
          entrega: null,
        },
      ],
      total: 1,
    },
  });
  let resolver!: (value: DocumentPicker.DocumentPickerResult) => void;
  vi.mocked(DocumentPicker.getDocumentAsync).mockReturnValue(
    new Promise((r) => {
      resolver = r;
    }),
  );
  await montar(<Tareas />);
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Cargar archivo: Ensayo" })
      .props.onPress(),
  );
  await act(async () => vista.unmount());
  await act(async () =>
    resolver({
      canceled: false,
      assets: [
        {
          uri: "file:///ensayo.pdf",
          lastModified: 0,
          name: "ensayo.pdf",
          mimeType: "application/pdf",
        },
      ],
    }),
  );
  expect(api.post).not.toHaveBeenCalled();
});
it("no abre enlace de pago que llega después de desmontar la pantalla", async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      saldoTotal: 100,
      cargos: [
        {
          id: 1,
          descripcion: "Colegiatura",
          fechaVencimiento: null,
          estatus: "PENDIENTE",
          total: 100,
          pagado: 0,
          saldo: 100,
        },
      ],
      pagos: [],
    },
  });
  let resolver!: (r: { data: { urlPago: string } }) => void;
  vi.mocked(api.post).mockReturnValue(
    new Promise((r) => {
      resolver = r;
    }),
  );
  await montar(<EstadoCuenta />);
  await act(async () =>
    vista.root.findAllByType(TouchableOpacity)[0].props.onPress(),
  );
  const confirmar = vi
    .mocked(Alert.alert)
    .mock.calls.at(-1)?.[2]
    ?.find((b) => b.text === "Continuar")?.onPress;
  await act(async () => confirmar?.());
  await act(async () => vista.unmount());
  await act(async () =>
    resolver({ data: { urlPago: "https://seguro.test/pago" } }),
  );
  expect(Linking.openURL).not.toHaveBeenCalled();
});

it("boleta móvil obtiene enlace propio y no abre una descarga si la pantalla se desmontó", async () => {
  let resolver!: (r: { data: { url: string } }) => void;
  vi.mocked(api.get).mockImplementation(async (ruta) => {
    if (ruta === "/reportes/mi-boleta/enlace")
      return new Promise((r) => {
        resolver = r;
      });
    return {
      data:
        ruta === "/calificaciones/mias/listado" ? { datos: [], total: 0 } : [],
    };
  });
  await montar(<Calificaciones />);
  const boton = vista.root.findAllByType(TouchableOpacity)[0];
  let peticion!: Promise<void>;
  await act(async () => {
    peticion = boton.props.onPress();
  });
  await act(async () => vista.unmount());
  await act(async () => {
    resolver({ data: { url: "/api/reportes/boleta-descarga/1?t=firmado" } });
    await peticion;
  });
  expect(Linking.openURL).not.toHaveBeenCalled();
});
it("boleta móvil selecciona inscripción propia para distinguir traslados del mismo ciclo", async () => {
  vi.mocked(api.get).mockImplementation(async (ruta) => ({
    data:
      ruta.startsWith("/boletas/") ? {disponible:false,estado:"PENDIENTE_PUBLICACION",historial:[]} : ruta === "/reportes/mis-boletas"
        ? [
            {
              inscripcionId: 9,
              cicloId: 2,
              ciclo: "2026",
              grupo: "1-A",
              plantel: "Centro",
            },
          ]
        : ruta === "/reportes/mi-boleta/enlace"
          ? { url: "/api/reportes/boleta-descarga/1?t=firmado" }
          : ruta === "/reportes/formatos/mi-boleta"
            ? {
                disponible: true,
                institucion: "Escuela",
                alumno: "QA",
                matricula: "QA1",
                filas: [],
                promedioGeneral: 80,
                aviso: "",
              }
            : ruta === "/calificaciones/mias/listado"
              ? { datos: [], total: 0 }
              : [],
  }));
  await montar(<Calificaciones />);
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Ver boleta de 2026, 1-A" })
      .props.onPress(),
  );
  expect(api.get).toHaveBeenCalledWith(
    "/reportes/formatos/mi-boleta",
    expect.objectContaining({ params: { inscripcionId: 9 } }),
  );
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Descargar mi boleta Excel" })
      .props.onPress(),
  );
  expect(api.get).toHaveBeenCalledWith("/reportes/mi-boleta/enlace", {
    params: { inscripcionId: 9, formato: "informativa-excel" },
  });
  expect(Linking.openURL).toHaveBeenCalledWith(
    "https://e.test/api/reportes/boleta-descarga/1?t=firmado",
  );
});

it("calificaciones descarta notas y consultas pendientes al cambiar de identidad", async () => {
  const nota = (nombre: string) => ({
    id: 1,
    parcial: 1,
    calificacion: 90,
    promedioOficial: null,
    grupoMateriaId: 1,
    grupoMateria: {
      materia: { clave: "MAT", nombre },
      grupo: { nombre: "A", ciclo: { id: 1, nombre: "2026" } },
    },
  });
  vi.mocked(api.get).mockImplementation(async (ruta) => ({
    data:
      ruta === "/calificaciones/mias/listado"
        ? { datos: [nota("Alumno anterior")], total: 1 }
        : [],
  }));
  await montar(<Calificaciones />);
  expect(texto()).toContain("Alumno anterior");
  let resolver!: (r: { data: { datos: unknown[]; total: number } }) => void;
  vi.mocked(api.get).mockImplementation(async (ruta) =>
    ruta === "/calificaciones/mias/listado"
      ? new Promise((r) => {
          resolver = r;
        })
      : { data: [] },
  );
  sesion.sub = 2;
  await act(async () => vista.update(<Calificaciones />));
  expect(texto()).not.toContain("Alumno anterior");
  sesion.sub = null;
  await act(async () => vista.update(<Calificaciones />));
  const llamadas = vi.mocked(api.get).mock.calls.length;
  await act(async () =>
    resolver({ data: { datos: [nota("Respuesta obsoleta")], total: 1 } }),
  );
  expect(texto()).not.toContain("Respuesta obsoleta");
  expect(api.get).toHaveBeenCalledTimes(llamadas);
});

it("bloquea nuevas órdenes cuando la consulta del saldo falla", async () => {
  const estado = {
    saldoTotal: 100,
    cargos: [
      {
        id: 1,
        descripcion: "Colegiatura",
        fechaVencimiento: null,
        estatus: "PENDIENTE",
        total: 100,
        pagado: 0,
        saldo: 100,
      },
    ],
    pagos: [],
  };
  vi.mocked(api.get).mockResolvedValue({ data: estado });
  await montar(<EstadoCuenta />);
  expect(vista.root.findAllByType(TouchableOpacity).length).toBeGreaterThan(0);
  vi.mocked(api.get).mockRejectedValueOnce(new Error("Sin conexión"));
  await act(async () => {
    vista.root.findByType(ScrollView).props.refreshControl.props.onRefresh();
  });
  expect(
    vista.root
      .findAllByType(Text)
      .some((n) =>
        String(n.props.children).includes(
          "saldos mostrados pueden estar desactualizados",
        ),
      ),
  ).toBe(true);
  const boton = vista.root.findByProps({ accessibilityLabel: "Pagar Colegiatura en línea. Saldo $100.00" });
  expect(boton.props.disabled).toBe(true);
  expect(api.post).not.toHaveBeenCalled();
});

it("revalida el importe antes de generar una orden y rechaza saldos modificados", async () => {
  const estado = {
    saldoTotal: 100,
    cargos: [
      {
        id: 1,
        descripcion: "Colegiatura",
        fechaVencimiento: null,
        estatus: "PENDIENTE",
        total: 100,
        pagado: 0,
        saldo: 100,
      },
    ],
    pagos: [],
  };
  vi.mocked(api.get).mockResolvedValue({ data: estado });
  await montar(<EstadoCuenta />);
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      ...estado,
      saldoTotal: 80,
      cargos: [{ ...estado.cargos[0], saldo: 80 }],
    },
  });
  const boton = vista.root.findByProps({ accessibilityLabel: "Pagar Colegiatura en línea. Saldo $100.00" });
  await act(async () => boton.props.onPress());
  const continuar = vi
    .mocked(Alert.alert)
    .mock.calls.at(-1)?.[2]
    ?.find((b) => b.text === "Continuar");
  await act(async () => continuar?.onPress?.());
  expect(api.post).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledWith(
    "El saldo cambió",
    expect.any(String),
  );
});

it("tareas conserva datos solo como referencia y bloquea entregas con información obsoleta", async () => {
  const tarea = {
    id: 3,
    titulo: "Trabajo",
    tipo: "TAREA",
    parcial: 1,
    fechaEntrega: null,
    entrega: null,
  };
  vi.mocked(api.get).mockResolvedValue({ data: { datos: [tarea], total: 1 } });
  await montar(<Tareas />);
  expect(
    vista.root.findByProps({ accessibilityLabel: "Cargar archivo: Trabajo" })
      .props.disabled,
  ).toBe(false);
  vi.mocked(api.get).mockRejectedValueOnce(new Error("Red interrumpida"));
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Actualizar tareas" })
      .props.onPress(),
  );
  expect(
    vista.root.findByProps({ accessibilityLabel: "Cargar archivo: Trabajo" })
      .props.disabled,
  ).toBe(true);
  expect(texto()).toContain("desactualizados");
  expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();

  vi.mocked(api.get).mockResolvedValueOnce({
    data: { datos: [tarea], total: 1 },
  });
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Actualizar tareas" })
      .props.onPress(),
  );
  expect(
    vista.root.findByProps({ accessibilityLabel: "Cargar archivo: Trabajo" })
      .props.disabled,
  ).toBe(false);
});

it("bloquea el envío si la consulta vence mientras el selector está abierto", async () => {
  const tarea = {
    id: 3,
    titulo: "Trabajo",
    tipo: "TAREA",
    parcial: 1,
    fechaEntrega: null,
    entrega: null,
  };
  vi.mocked(api.get).mockResolvedValue({ data: { datos: [tarea], total: 1 } });
  await montar(<Tareas />);
  let resolver!: (
    valor: Awaited<ReturnType<typeof DocumentPicker.getDocumentAsync>>,
  ) => void;
  vi.mocked(DocumentPicker.getDocumentAsync).mockReturnValueOnce(
    new Promise((r) => {
      resolver = r;
    }),
  );
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Cargar archivo: Trabajo" })
      .props.onPress(),
  );
  const reloj = vi
    .spyOn(Date, "now")
    .mockReturnValue(Date.now() + 5 * 60_000 + 1);
  try {
    await act(async () =>
      resolver({
        canceled: false,
        assets: [
          {
            uri: "file:///trabajo.pdf",
            name: "trabajo.pdf",
            size: 10,
            lastModified: 0,
          },
        ],
      }),
    );
    expect(api.post).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      "Actualiza tus tareas",
      expect.any(String),
    );
  } finally {
    reloj.mockRestore();
  }
});

it("rechaza crear una copia temporal del adjunto cuando el preflight online falla", async () => {
  const tarea = {
    id: 8,
    titulo: "Informe",
    tipo: "TAREA",
    parcial: 1,
    fechaEntrega: null,
    entrega: null,
  };
  vi.mocked(api.get)
    .mockResolvedValueOnce({ data: { datos: [tarea], total: 1 } })
    .mockRejectedValueOnce(new Error("Sin red"));
  await montar(<Tareas />);
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Cargar archivo: Informe" })
      .props.onPress(),
  );
  expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledWith(
    "No se pudo seleccionar el archivo",
    expect.any(String),
  );
});

it("activa una cuenta de alumno, impide duplicados y limpia los secretos al terminar", async () => {
  vi.mocked(api.post).mockResolvedValueOnce({
    data: {
      mensaje: "Solicitud recibida; revisa tu correo si está disponible",
    },
  });
  await montar(<ActivarCuenta volver={vi.fn()} />);
  await escribir("Correo institucional", "alumno@example.test");
  await act(async () =>
    vista.root.findByProps({ accessibilityLabel: "Continuar" }).props.onPress(),
  );
  expect(api.post).toHaveBeenCalledWith("/auth/solicitar-activacion", {
    email: "alumno@example.test",
  });
  await escribir("Código de verificación de 64 caracteres", "A".repeat(64));
  await act(async () =>
    vista.root.findByProps({ accessibilityLabel: "Continuar" }).props.onPress(),
  );
  await escribir("Nueva contraseña", "Nueva_Segura_42!");
  await escribir("Confirmar nueva contraseña", "Distinta_42!");
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Activar cuenta" })
      .props.onPress(),
  );
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(texto()).toContain("no coinciden");
  await escribir("Confirmar nueva contraseña", "Nueva_Segura_42!");
  let resolver!: (valor: { data: { mensaje: string } }) => void;
  vi.mocked(api.post).mockReturnValueOnce(
    new Promise((r) => {
      resolver = r;
    }),
  );
  await act(async () => {
    const boton = vista.root.findByProps({
      accessibilityLabel: "Activar cuenta",
    });
    boton.props.onPress();
    boton.props.onPress();
  });
  expect(api.post).toHaveBeenCalledTimes(2);
  expect(api.post).toHaveBeenLastCalledWith("/auth/activar-cuenta", {
    token: "a".repeat(64),
    password: "Nueva_Segura_42!",
  });
  await act(async () => resolver({ data: { mensaje: "Cuenta activada" } }));
  expect(texto()).toContain("Cuenta activada");
  expect(
    vista.root.findAllByProps({ accessibilityLabel: "Código de activación" }),
  ).toHaveLength(0);
});

it("no abre el selector si la pantalla se desmonta durante el preflight", async () => {
  const tarea = {
    id: 3,
    titulo: "Trabajo",
    tipo: "TAREA",
    parcial: 1,
    fechaEntrega: null,
    entrega: null,
  };
  vi.mocked(api.get).mockResolvedValueOnce({
    data: { datos: [tarea], total: 1 },
  });
  await montar(<Tareas />);
  let resolver!: (valor: {
    data: { datos: (typeof tarea)[]; total: number };
  }) => void;
  vi.mocked(api.get).mockReturnValueOnce(
    new Promise((r) => {
      resolver = r;
    }),
  );
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Cargar archivo: Trabajo" })
      .props.onPress(),
  );
  await act(async () => vista.unmount());
  await act(async () => resolver({ data: { datos: [tarea], total: 1 } }));
  expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
});

it("CURP se oculta por defecto y vuelve a ocultarse tras 30 segundos", async () => {
  const curp = "GODE561231HDFRRN09";
  vi.mocked(api.get).mockResolvedValue({
    data: {
      matricula: "PRIV-001",
      curp,
      usuario: { nombre: "Alumno", apellidoPaterno: "Prueba" },
      plantel: { nombre: "Plantel" },
    },
  });
  await montar(<Perfil />);
  expect(texto()).not.toContain(curp);
  vi.useFakeTimers();
  try {
    await act(async () =>
      vista.root
        .findByProps({ accessibilityLabel: "Mostrar CURP completa" })
        .props.onPress(),
    );
    expect(texto()).toContain(curp);
    const cambio = vi.mocked(AppState.addEventListener).mock.calls.at(-1)![1];
    await act(async () => cambio("background"));
    expect(texto()).not.toContain(curp);
    await act(async () =>
      vista.root
        .findByProps({ accessibilityLabel: "Mostrar CURP completa" })
        .props.onPress(),
    );
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(texto()).not.toContain(curp);
  } finally {
    vi.useRealTimers();
  }
});

it("inicio permite abrir las secciones aunque el resumen siga cargando", async () => {
  vi.mocked(api.get).mockImplementation(() => new Promise(() => {}));
  await montar(<Inicio />);
  for (const [titulo, ruta] of [
    ["Materias y tareas", "Materias"],
    ["Ver últimas calificaciones", "Calificaciones"],
    ["Estado de cuenta", "Pagos"],
  ]) {
    await act(async () =>
      vista.root.findByProps({ accessibilityLabel: titulo }).props.onPress(),
    );
    expect(sesion.navegar).toHaveBeenLastCalledWith(ruta);
  }
  await act(async () => vista.root.findByProps({accessibilityLabel: "Consultar mi carrera"}).props.onPress());
  expect(sesion.navegar).toHaveBeenLastCalledWith("Perfil", {screen:"MiCarrera",initial:false});
  await act(async () => vista.root.findByProps({accessibilityLabel: "Consultar mis documentos"}).props.onPress());
  expect(sesion.navegar).toHaveBeenLastCalledWith("Perfil", { screen: "MisDocumentos", initial: false });
});

it("inicio no confunde un saldo no disponible con no tener adeudos", async () => {
  vi.mocked(api.get).mockImplementation(async (ruta) => {
    if (ruta === "/finanzas/me/estado-cuenta") throw new Error("Sin respuesta");
    return { data: [] };
  });
  await montar(<Inicio />);
  const textos = vista.root
    .findAllByType(Text)
    .map((nodo) => nodo.props.children)
    .flat()
    .join(" ");
  expect(textos).toContain("No se pudo consultar tu saldo");
  expect(textos).not.toContain("No tienes saldo pendiente");
});

it("calificaciones pagina desde servidor y conserva el promedio oficial sin recargar boletas", async () => {
  const nota = (nombre: string) => ({
    id: 1,
    parcial: 1,
    calificacion: 80,
    promedioOficial: 90,
    grupoMateriaId: 1,
    grupoMateria: {
      materia: { clave: "MAT", nombre },
      grupo: { nombre: "A", ciclo: { id: 1, nombre: "2026" } },
    },
  });
  vi.mocked(api.get).mockImplementation(async (ruta, config) => ({
    data:
      ruta === "/calificaciones/mias/listado"
        ? {
            datos: [
              nota(
                (config?.params as { pagina: number }).pagina === 1
                  ? "Primera página"
                  : "Segunda página",
              ),
            ],
            total: 11,
          }
        : [],
  }));
  await montar(<Calificaciones />);
  expect(texto()).toContain("Primera página");
  const boletas = vi
    .mocked(api.get)
    .mock.calls.filter(([ruta]) => ruta === "/reportes/mis-boletas").length;
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Página siguiente" })
      .props.onPress(),
  );
  expect(api.get).toHaveBeenCalledWith("/calificaciones/mias/listado", {
    params: { pagina: 2, porPagina: 10 },
  });
  expect(texto()).toContain("Segunda página");
  expect(texto()).not.toContain("Primera página");
  expect(texto()).toContain("90");
  expect(
    vi
      .mocked(api.get)
      .mock.calls.filter(([ruta]) => ruta === "/reportes/mis-boletas"),
  ).toHaveLength(boletas);
});
it("el caché de calificaciones no usa la página uno para suplir una página dos sin conexión", async () => {
  configurarCacheAcademica(1);
  const nota = {
    id: 1,
    parcial: 1,
    calificacion: 80,
    promedioOficial: null,
    grupoMateriaId: 1,
    grupoMateria: {
      materia: { clave: "MAT", nombre: "Nota cacheada" },
      grupo: { nombre: "A", ciclo: { id: 1, nombre: "2026" } },
    },
  };
  vi.mocked(api.get).mockImplementation(async (ruta, config) => {
    if (ruta !== "/calificaciones/mias/listado") return { data: [] };
    if ((config?.params as { pagina: number }).pagina === 1)
      return { data: { datos: [nota], total: 11 } };
    throw Object.assign(new Error("Sin red en página dos"), {
      code: "ERR_NETWORK",
    });
  });
  await montar(<Calificaciones />);
  expect(texto()).toContain("Nota cacheada");
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Página siguiente" })
      .props.onPress(),
  );
  expect(texto()).not.toContain("Nota cacheada");
  expect(
    vista.root.findByProps({ accessibilityLabel: "Reintentar carga" }),
  ).toBeTruthy();
  expect(texto()).not.toContain("copia de calificaciones de esta sesión");
  configurarCacheAcademica(null);
});

it("pagina tareas en servidor y vuelve a validar solo la tarea elegida antes de entregar", async () => {
  const tarea = {
    id: 3,
    titulo: "Trabajo paginado",
    tipo: "TAREA",
    parcial: 1,
    fechaEntrega: null,
    entrega: null,
  };
  vi.mocked(api.get).mockResolvedValue({ data: { datos: [tarea], total: 12 } });
  await montar(<Tareas />);
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Página siguiente" })
      .props.onPress(),
  );
  expect(api.get).toHaveBeenLastCalledWith("/alumnos/me/tareas/listado", {
    params: { pagina: 2, porPagina: 10 },
  });
  vi.mocked(api.get).mockResolvedValueOnce({data:tarea});
  vi.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
    canceled: true,
    assets: null,
  });
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Cargar archivo: Trabajo paginado" })
      .props.onPress(),
  );
  expect(api.get).toHaveBeenLastCalledWith("/alumnos/me/tareas/3");
  expect(DocumentPicker.getDocumentAsync).toHaveBeenCalled();
});

it("restaura el contador de activación al remontar sin solicitar otro correo", async () => {
  vi.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(
    JSON.stringify({
      email: "alumno@example.test",
      hasta: Date.now() + 60_000,
    }),
  );
  await montar(
    <ActivarCuenta
      volver={() => undefined}
      correoInicial="alumno@example.test"
    />,
  );
  await act(async () =>
    vista.root.findByProps({ accessibilityLabel: "Continuar" }).props.onPress(),
  );
  expect(api.post).not.toHaveBeenCalled();
  expect(texto()).toContain("Solicitar uno nuevo en");
  expect(
    vista.root.findByProps({
      accessibilityLabel: "Código de verificación de 64 caracteres",
    }),
  ).toBeTruthy();
});

it("permite continuar después de solicitar el código si falla el almacenamiento local", async () => {
  vi.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(
    new Error("almacenamiento no disponible"),
  );
  await montar(
    <ActivarCuenta
      volver={() => undefined}
      correoInicial="alumno@example.test"
    />,
  );
  await act(async () =>
    vista.root.findByProps({ accessibilityLabel: "Continuar" }).props.onPress(),
  );
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(
    vista.root.findByProps({
      accessibilityLabel: "Código de verificación de 64 caracteres",
    }),
  ).toBeTruthy();
});

it("recupera desde Login, valida confirmación y limpia código y contraseñas al guardar", async () => {
  vi.mocked(api.post).mockResolvedValue({
    data: { mensaje: "Si la cuenta existe, recibirás instrucciones" },
  });
  await montar(<Login />);
  await escribir("Correo institucional", " alumno@example.test ");
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "¿Olvidaste tu contraseña?" })
      .props.onPress(),
  );
  expect(texto()).toContain("Recupera tu contraseña");
  await act(async () =>
    vista.root.findByProps({ accessibilityLabel: "Continuar" }).props.onPress(),
  );
  expect(api.post).toHaveBeenLastCalledWith("/auth/forgot-password", {
    email: "alumno@example.test",
  });
  await escribir("Código de verificación de 32 caracteres", "A".repeat(32));
  await act(async () =>
    vista.root.findByProps({ accessibilityLabel: "Continuar" }).props.onPress(),
  );
  await escribir("Nueva contraseña", "Nueva_Segura_42!");
  await escribir("Confirmar nueva contraseña", "Diferente_42!");
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Guardar nueva contraseña" })
      .props.onPress(),
  );
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(texto()).toContain("no coinciden");
  await escribir("Confirmar nueva contraseña", "Nueva_Segura_42!");
  let resolver!: (v: { data: { mensaje: string } }) => void;
  vi.mocked(api.post).mockReturnValueOnce(
    new Promise((r) => {
      resolver = r;
    }),
  );
  await act(async () => {
    const boton = vista.root.findByProps({
      accessibilityLabel: "Guardar nueva contraseña",
    });
    boton.props.onPress();
    boton.props.onPress();
  });
  expect(api.post).toHaveBeenCalledTimes(2);
  expect(api.post).toHaveBeenLastCalledWith("/auth/reset-password", {
    token: "a".repeat(32),
    password: "Nueva_Segura_42!",
  });
  await act(async () => resolver({ data: { mensaje: "Guardado" } }));
  expect(texto()).toContain("Contraseña actualizada");
  expect(texto()).not.toContain("Nueva_Segura_42!");
  expect(texto()).not.toContain("a".repeat(32));
});
it("permite usar el código recibido sin solicitar otro y conserva el flujo ante un código rechazado", async () => {
  await montar(<ActivarCuenta recuperacion volver={vi.fn()} />);
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Ya tengo un código" })
      .props.onPress(),
  );
  expect(api.post).not.toHaveBeenCalled();
  await escribir("Código de verificación de 32 caracteres", "a".repeat(32));
  await act(async () =>
    vista.root.findByProps({ accessibilityLabel: "Continuar" }).props.onPress(),
  );
  await escribir("Nueva contraseña", "Nueva_Segura_42!");
  await escribir("Confirmar nueva contraseña", "Nueva_Segura_42!");
  vi.mocked(api.post).mockRejectedValueOnce(new Error("Código vencido"));
  await act(async () =>
    vista.root
      .findByProps({ accessibilityLabel: "Guardar nueva contraseña" })
      .props.onPress(),
  );
  expect(texto()).toContain("No se pudo completar");
  expect(texto()).not.toContain("Contraseña actualizada");
  expect(
    vista.root.findByProps({ accessibilityLabel: "Guardar nueva contraseña" })
      .props.disabled,
  ).toBe(false);
});

it("los pendientes abren actividades y pagos y señalan datos anteriores cuando falla actualizar", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: [
      { titulo: "Actividades sin entrega", cantidad: 2 },
      { titulo: "Cargos por cubrir", cantidad: 1 },
    ],
  });
  await montar(<PendientesAlumno />);
  const botones = vista.root.findAllByType(TouchableOpacity);
  await act(async () => botones[0].props.onPress());
  expect(sesion.navegar).toHaveBeenLastCalledWith("Materias", { screen: "MisTareas", initial: false });
  await act(async () => botones[1].props.onPress());
  expect(sesion.navegar).toHaveBeenLastCalledWith("Pagos");
  vi.mocked(api.get).mockRejectedValueOnce(new Error("Sin conexión"));
  await act(async () => botones[botones.length - 1].props.onPress());
  expect(texto()).toContain("Los datos mostrados son de la consulta anterior");
  expect(texto()).not.toContain("Estás al día");
});
it("envía una respuesta escrita de 3000 caracteres sin abrir el selector de archivos", async () => {
  const tarea = {
    id: 81,
    titulo: "Respuesta directa",
    tipo: "TAREA",
    parcial: 1,
    fechaEntrega: null,
    entrega: null,
  };
  vi.mocked(api.get).mockResolvedValue({ data: { datos: [tarea], total: 1 } });
  await montar(<Tareas />);
  await act(async () =>
    vista.root
      .findByProps({
        accessibilityLabel: "Escribir respuesta: Respuesta directa",
      })
      .props.onPress(),
  );
  const editor = vista.root.findByProps({
    accessibilityLabel: "Respuesta escrita: Respuesta directa",
  });
  expect(editor.props.maxLength).toBe(3000);
  await escribir("Respuesta escrita: Respuesta directa", "a".repeat(3000));
  await act(async () =>
    vista.root
      .findByProps({
        accessibilityLabel: "Enviar respuesta: Respuesta directa",
      })
      .props.onPress(),
  );
  expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();
  expect(api.post).toHaveBeenCalledTimes(1);
  const form = vi.mocked(api.post).mock.calls[0][1] as FormData;
  expect(form.get("respuestaTexto")).toBe("a".repeat(3000));
  expect(form.has("archivo")).toBe(false);
});
it.each(["", "   ", "a".repeat(3001)])(
  "bloquea una respuesta escrita vacía o fuera del límite",
  async (respuesta) => {
    const tarea = {
      id: 82,
      titulo: "Texto inválido",
      tipo: "TAREA",
      parcial: 1,
      fechaEntrega: null,
      entrega: null,
    };
    vi.mocked(api.get).mockResolvedValue({
      data: { datos: [tarea], total: 1 },
    });
    await montar(<Tareas />);
    await act(async () =>
      vista.root
        .findByProps({
          accessibilityLabel: "Escribir respuesta: Texto inválido",
        })
        .props.onPress(),
    );
    await escribir("Respuesta escrita: Texto inválido", respuesta);
    await act(async () =>
      vista.root
        .findByProps({ accessibilityLabel: "Enviar respuesta: Texto inválido" })
        .props.onPress(),
    );
    expect(api.post).not.toHaveBeenCalled();
    expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      "Revisa tu respuesta",
      expect.any(String),
    );
  },
);

it("estado de cuenta no muestra saldo del alumno anterior al cambiar de identidad", async () => {
  vi.mocked(api.get).mockImplementation(async () => ({
    data: {
      saldoTotal: sesion.sub === 1 ? 1234 : 700,
      cargos: [{ id: 1, descripcion: sesion.sub === 1 ? "Colegiatura anterior" : "Colegiatura nueva", fechaVencimiento: null, estatus: "PENDIENTE", total: 1234, pagado: 0, saldo: sesion.sub === 1 ? 1234 : 700 }],
      pagos: [],
    },
  }));
  await montar(<EstadoCuenta />);
  expect(vista.root.findAllByType(Text).map(n => n.children.filter(c => typeof c === "string").join(" ")).join(" ")).toContain("Colegiatura anterior");
  sesion.sub = 2;
  await act(async () => {
    vista.update(<EstadoCuenta />);
  });
  expect(vista.root.findAllByType(Text).map(n => n.children.filter(c => typeof c === "string").join(" ")).join(" ")).not.toContain("Colegiatura anterior");
  expect(vista.root.findAllByType(Text).map(n => n.children.filter(c => typeof c === "string").join(" ")).join(" ")).toContain("Colegiatura nueva");
});

it.each(["saldo", "orden"])("ignora la respuesta de %s y no abre pagos tras cambiar de alumno", async (fase) => {
  const cuenta = (usuario: number) => ({ saldoTotal: 100, cargos: [{ id: usuario, descripcion: `Cargo ${usuario}`, fechaVencimiento: null, estatus: "PENDIENTE", total: 100, pagado: 0, saldo: 100 }], pagos: [] });
  let resolver!: (r: {data: ReturnType<typeof cuenta>}) => void;
  let resolverOrden!: (r: {data: {urlPago: string}}) => void;
  let lecturas = 0;
  vi.mocked(api.get).mockImplementation(async () => {
    lecturas++;
    if (fase === "saldo" && lecturas === 2) return new Promise(r => { resolver = r; });
    return { data: cuenta(sesion.sub ?? 0) };
  });
  vi.mocked(api.post).mockImplementation(() => new Promise(r => { resolverOrden = r; }));
  await montar(<EstadoCuenta />);
  const pagar = vista.root.findAllByType(TouchableOpacity).find(n => String(n.props.accessibilityLabel).startsWith('Pagar Cargo 1'))!;
  await act(async () => pagar.props.onPress());
  const continuar = vi.mocked(Alert.alert).mock.calls.at(-1)?.[2]?.find(b => b.text === 'Continuar')?.onPress;
  expect(continuar).toBeTruthy();
  await act(async () => { continuar?.(); });
  if (fase === "orden") expect(api.post).toHaveBeenCalledTimes(1);
  sesion.sub = 2;
  await act(async () => { vista.update(<EstadoCuenta />); });
  await act(async () => {
    if (fase === "saldo") resolver({data:cuenta(1)});
    else resolverOrden({data:{urlPago:'https://pagos.example.invalid/orden-anterior'}});
  });
  if (fase === "saldo") expect(api.post).not.toHaveBeenCalled();
  expect(Linking.openURL).not.toHaveBeenCalled();
  const visibles = vista.root.findAllByType(Text).map(n => n.children.filter(c => typeof c === 'string').join(' ')).join(' ');
  expect(visibles).toContain('Cargo 2');
  expect(visibles).not.toContain('Cargo 1');
});

it('Inicio muestra boletas publicadas pendientes y permite ir a Calificaciones',async()=>{
 vi.mocked(api.get).mockResolvedValue({data:{total:2,datos:[]}});
 await montar(<PendientesBoletas/>);
 expect(texto()).toContain('Tienes 2 boletas pendientes de aceptación.');
 const boton=vista.root.findAllByType(TouchableOpacity).find(b=>b.findAll(n=>n.children.some(c=>typeof c==='string'&&c==='Revisar mis boletas')).length>0)!;
 await act(async()=>boton.props.onPress());expect(sesion.navegar).toHaveBeenCalledWith('Calificaciones');
});

it("los pendientes sin registros dicen que el alumno está al día y las faltas abren asistencias", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({ data: [{ titulo: "Actividades sin entrega", cantidad: 0 }] });
  await montar(<PendientesAlumno />);
  expect(texto()).toContain("Estás al día");
  vi.mocked(api.get).mockResolvedValueOnce({ data: [{ titulo: "Faltas registradas este mes", cantidad: 2 }] });
  await act(async () => vista.root.findByProps({ accessibilityLabel: "Actualizar pendientes" }).props.onPress());
  await act(async () => vista.root.findByProps({ accessibilityLabel: "Faltas este mes: 2" }).props.onPress());
  expect(sesion.navegar).toHaveBeenLastCalledWith("Tramites", { vista: "asistencias" });
});
it("separa las tareas por entregar y muestra instrucciones y archivo entregado al abrirlas", async () => {
  const comun = { tipo: "TAREA", parcial: 1, fechaEntrega: null };
  vi.mocked(api.get).mockImplementation(async (ruta) => ({
    data: ruta === "/archivos/entregas/9/enlace" ? { url: "/api/archivos/entregas/9?t=firmado" } : { total: 2, datos: [
      { ...comun, id: 1, titulo: "Mapa", descripcion: "Colorea los estados", entrega: { id: 9, estatus: "TARDE", calificacion: null, archivoNombre: "mapa.pdf", fechaEntregado: "2026-12-01T18:00:00Z" } },
      { ...comun, id: 2, titulo: "Ensayo", descripcion: "Dos cuartillas", entrega: null },
    ] },
  }));
  await montar(<Tareas />);
  expect(texto().indexOf("Ensayo")).toBeLessThan(texto().indexOf("Mapa"));
  expect(texto()).toContain("Por entregar");
  expect(texto()).toContain("Entregada tarde");
  expect(texto()).not.toContain("Dos cuartillas");
  await act(async () => vista.root.findByProps({ accessibilityLabel: "Ver y entregar: Ensayo" }).props.onPress());
  expect(texto()).toContain("Dos cuartillas");
  await act(async () => vista.root.findByProps({ accessibilityLabel: "Ver mi entrega: Mapa" }).props.onPress());
  expect(texto()).not.toContain("Dos cuartillas");
  expect(texto()).toContain("mapa.pdf");
  await act(async () => vista.root.findByProps({ accessibilityLabel: "Abrir mi archivo: Mapa" }).props.onPress());
  expect(Linking.openURL).toHaveBeenCalledWith("https://e.test/api/archivos/entregas/9?t=firmado");
});
it("explica que la nota de tareas es distinta de la calificación oficial y muestra vacío real", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({ data: { total: 1, datos: [
    { id: 1, titulo: "Mapa", tipo: "TAREA", parcial: 1, fechaEntrega: null, entrega: { estatus: "CALIFICADA", calificacion: 9 } }] } });
  await montar(<Tareas />);
  expect(texto()).toContain("la calificación oficial está en Mis calificaciones");
  await act(async () => vista.unmount());
  vi.mocked(api.get).mockImplementation(async ruta => ({
    data: ruta === "/alumnos/me/tareas/listado" ? { datos: [], total: 0 } : [],
  }));
  await montar(<Tareas />);
  expect(texto()).toContain("Aún no tienes tareas");
});

function planAlumnoPrueba(id:number,nombre:string){
  return {id,carrera:nombre,version:'2020',plantel:'Campus QA',nivel:'Licenciatura',rvoeReferencia:'QA',acreditadas:1,
    resumen:{total:2,conteos:{ACREDITADA:1,EN_CURSO:0,NO_ACREDITADA:0,POR_CURSAR:1,PENDIENTE:0,POR_CONCILIAR:0,SIN_REGLA:0},porcentaje:50,creditosPlan:null,creditosAcreditados:null,conclusionCurricular:false},
    materias:[{id:1,nombre:'Materia aprobada',periodo:1,estado:'Acreditada',codigoEstado:'ACREDITADA',creditos:null,tipo:null,resolucionRegistrada:false},{id:2,nombre:'Materia futura',periodo:2,estado:'Sin cursar',codigoEstado:'POR_CURSAR',creditos:null,tipo:null,resolucionRegistrada:true}]};
}
it('Mi carrera consulta avance, filtra materias y distingue créditos sin confirmar',async()=>{
  vi.mocked(api.get).mockResolvedValue({data:[planAlumnoPrueba(1,'Carrera QA')]});
  await montar(<AvancePlan/>);
  expect(api.get).toHaveBeenCalledWith('/academico/control-curricular/mi-avance');
  expect(texto()).toContain('Carrera QA');expect(texto()).toContain('50');
  await act(async()=>vista.root.findByProps({accessibilityLabel:'Por cursar: 1'}).props.onPress());
  expect(texto()).toContain('Materia futura');expect(texto()).not.toContain('Materia aprobada');
  expect(texto()).toContain('no concede acreditación');
  const creditos=vista.root.findAllByType(TouchableOpacity).find(b=>b.findAll(n=>n.children.some(c=>c==='Mis créditos')).length>0)!;
  await act(async()=>creditos.props.onPress());
  expect(texto()).toContain('Sin confirmar');
});
it('Mi carrera no muestra una respuesta tardía de otra sesión',async()=>{
  let resolver!: (r:{data:ReturnType<typeof planAlumnoPrueba>[]})=>void;
  vi.mocked(api.get).mockImplementation(()=>sesion.sub===1?new Promise(r=>{resolver=r;}):Promise.resolve({data:[planAlumnoPrueba(2,'Carrera nueva')]}));
  await montar(<AvancePlan/>);
  sesion.sub=2;await act(async()=>vista.update(<AvancePlan/>));
  await act(async()=>resolver({data:[planAlumnoPrueba(1,'Carrera anterior')]}));
  expect(texto()).toContain('Carrera nueva');expect(texto()).not.toContain('Carrera anterior');
});


it('Mi carrera combina búsqueda sin acentos, periodo y estatus sin consultar nuevamente la API', async () => {
  const plan = planAlumnoPrueba(1,'Carrera QA');
  plan.materias[0].nombre = 'Matemáticas';
  plan.materias[1].nombre = 'Matemáticas avanzadas';
  vi.mocked(api.get).mockResolvedValue({data:[plan]});
  await montar(<AvancePlan/>);
  await escribir('Buscar materia','MATEMATICAS');
  expect(texto()).toContain('Matemáticas avanzadas');
  await act(async()=>vista.root.findByProps({accessibilityLabel:'Periodo 1'}).props.onPress());
  expect(texto()).toContain('Matemáticas');
  expect(texto()).not.toContain('Matemáticas avanzadas');
  await act(async()=>vista.root.findByProps({accessibilityLabel:'Por cursar: 1'}).props.onPress());
  expect(texto()).toContain('No hay materias que coincidan con los filtros.');
  await act(async()=>vista.root.findByProps({accessibilityLabel:'Limpiar filtros'}).props.onPress());
  expect(texto()).toContain('Matemáticas avanzadas');
  expect(api.get).toHaveBeenCalledTimes(1);
});

it('Mi carrera distingue periodos sin confirmar y limpia los filtros al cambiar de programa', async () => {
  const primero = planAlumnoPrueba(1,'Carrera A');
  const segundo = planAlumnoPrueba(2,'Carrera B');
  const planSinPeriodo = {...primero,materias:primero.materias.map((m,i)=>({...m,periodo:i===0?null:m.periodo}))};
  segundo.materias[0].nombre = 'Materia de otra carrera';
  vi.mocked(api.get).mockResolvedValue({data:[planSinPeriodo,segundo]});
  await montar(<AvancePlan/>);
  await act(async()=>vista.root.findByProps({accessibilityLabel:'Periodo sin confirmar'}).props.onPress());
  expect(texto()).toContain('Materia aprobada');
  expect(texto()).not.toContain('Materia futura');
  await act(async()=>vista.root.findByProps({accessibilityLabel:'Carrera B · Campus QA · 2020'}).props.onPress());
  expect(texto()).toContain('Materia de otra carrera');
  expect(texto()).toContain('Materia futura');
});

it('bandeja alumno pagina, filtra y actualiza avisos leídos', async () => {
  let leida = false;
  const alLeer = vi.fn();
  vi.mocked(api.get).mockImplementation(async () => ({
    data: { datos: [{ id: 3, titulo: 'Aviso de prueba', mensaje: 'Contenido', tipo: 'ACADEMICA', leida, createdAt: '2026-12-01T12:00:00Z' }], total: 25, pagina: 1, porPagina: 10, noLeidas: leida ? 119 : 120 },
  }));
  vi.mocked(api.patch).mockImplementation(async () => { leida = true; return { data: { ok: true } }; });
  await montar(<BandejaAvisos alLeer={alLeer} />);
  expect(texto()).toContain('120 sin leer');
  const presionar = async (etiqueta: string) => {
    const boton = vista.root.findByProps({ accessibilityLabel: etiqueta });
    expect(boton).toBeTruthy();
    await act(async () => boton?.props.onPress());
  };
  await presionar('Siguiente');
  expect(api.get).toHaveBeenLastCalledWith('/notificaciones/mias/listado', { params: { pagina: 2, porPagina: 10, estado: 'TODAS' } });
  await presionar('Sin leer');
  await presionar('Académico');
  expect(api.get).toHaveBeenLastCalledWith('/notificaciones/mias/listado', { params: { pagina: 1, porPagina: 10, estado: 'NO_LEIDAS', tipo: 'ACADEMICA' } });
  await presionar('Marcar como leído: Aviso de prueba');
  expect(api.patch).toHaveBeenCalledWith('/notificaciones/3/leer');
  expect(alLeer).toHaveBeenCalledWith(3);
  expect(texto()).toContain('119 sin leer');
});

it("usa el logo local de IUA cuando no se han configurado logos", async () => {
  await montar(<Login />);
  expect(vista.root.findByType(Image).props.source).toBe(logoIua);
});

it("recupera el logo local de IUA si fallan los dos logos remotos", async () => {
  marcaPrueba.logoAlumnoUrl = '/uploads/alumno.webp';
  marcaPrueba.logoUrl = '/uploads/institucional.webp';
  await montar(<Login />);
  const imagen = () => vista.root.findByType(Image).props;
  expect(imagen().source.uri).toBe('https://e.test/uploads/alumno.webp');
  await act(async () => { imagen().onError(); });
  expect(imagen().source.uri).toBe('https://e.test/uploads/institucional.webp');
  await act(async () => { imagen().onError(); });
  expect(imagen().source).toBe(logoIua);
  expect(imagen().accessibilityLabel).toBe('Logo de IUA Universidad');
});
