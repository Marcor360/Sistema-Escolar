import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Text } from './Texto';
import { api, mensajeDeError } from '../api/client';
import { crearControlLectura } from '../api/lectura-vigente';
import { ErrorCarga, Tarjeta, useBase } from '../screens/comunes';
import { useTemaAlumno } from '../tema-alumno';
import type { AvisoInicio } from '../screens/inicio-resumen';

type Estado = 'TODAS' | 'NO_LEIDAS' | 'LEIDAS';
type Tipo = '' | 'GENERAL' | 'ACADEMICA' | 'FINANCIERA';
type Aviso = AvisoInicio & { tipo: Exclude<Tipo, ''> };
interface Bandeja { datos: Aviso[]; total: number; pagina: number; porPagina: number; noLeidas: number }
const estados: { valor: Estado; etiqueta: string }[] = [{ valor: 'TODAS', etiqueta: 'Todos' }, { valor: 'NO_LEIDAS', etiqueta: 'Sin leer' }, { valor: 'LEIDAS', etiqueta: 'Leídos' }];
const tipos: { valor: Tipo; etiqueta: string }[] = [{ valor: '', etiqueta: 'Todos los tipos' }, { valor: 'GENERAL', etiqueta: 'General' }, { valor: 'ACADEMICA', etiqueta: 'Académico' }, { valor: 'FINANCIERA', etiqueta: 'Financiero' }];
const POR_PAGINA = 10;

function Opcion({ etiqueta, etiquetaAccesible, seleccionada, deshabilitada, accion }: { etiqueta: string; etiquetaAccesible?: string; seleccionada?: boolean; deshabilitada?: boolean; accion: () => void }) {
  const { colores } = useTemaAlumno();
  return <Pressable accessibilityRole="button" accessibilityLabel={etiquetaAccesible ?? etiqueta} accessibilityState={{ selected: seleccionada, disabled: !!deshabilitada }}
    disabled={deshabilitada} onPress={accion} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', borderWidth: 1, borderColor: seleccionada ? colores.enlace : colores.linea, borderRadius: 8, paddingHorizontal: 12, backgroundColor: seleccionada ? colores.suave : colores.superficie, opacity: deshabilitada ? .6 : 1 }}>
    <Text style={{ color: colores.enlace, fontWeight: seleccionada ? '700' : '500' }}>{etiqueta}</Text>
  </Pressable>;
}

export function BandejaAvisos({ alLeer }: { alLeer: (id: number) => void }) {
  const base = useBase();
  const [estado, setEstado] = useState<Estado>('TODAS');
  const [tipo, setTipo] = useState<Tipo>('');
  const [pagina, setPagina] = useState(1);
  const [revision, setRevision] = useState(0);
  const [bandeja, setBandeja] = useState<Bandeja | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [marcando, setMarcando] = useState<number | null>(null);
  const lectura = useRef(crearControlLectura());
  const recargar = () => setRevision(n => n + 1);

  useFocusEffect(useCallback(() => {
    setCargando(true);
    setError('');
    void lectura.current.cargar(
      async () => {
        const { data } = await api.get<Bandeja>('/notificaciones/mias/listado', { params: { pagina, porPagina: POR_PAGINA, estado, ...(tipo ? { tipo } : {}) } });
        if (!Array.isArray(data.datos)) throw Error('No se pudo consultar el historial de avisos');
        return data;
      },
      datos => {
        if (pagina > 1 && (pagina - 1) * POR_PAGINA >= datos.total) { setPagina(1); return; }
        setBandeja(datos);
      },
      fallo => setError(mensajeDeError(fallo)),
      () => setCargando(false),
    );
    return () => lectura.current.invalidar();
  }, [pagina, estado, tipo, revision]));

  const leer = async (aviso: Aviso) => {
    if (marcando !== null || cargando || aviso.leida) return;
    setMarcando(aviso.id);
    setError('');
    try {
      await api.patch(`/notificaciones/${aviso.id}/leer`);
      alLeer(aviso.id);
      recargar();
    } catch (fallo) { setError(mensajeDeError(fallo)); }
    finally { setMarcando(null); }
  };

  const bloqueado = marcando !== null || cargando;
  return <Tarjeta>
    <Text accessibilityRole="header" style={base.tituloTarjeta}>Historial de avisos</Text>
    <Text style={base.secundario}>Los avisos son informativos. Marca como leído sin modificar tus tareas ni cargos.</Text>
    {bandeja && <Text accessibilityLiveRegion="polite" style={base.secundario}>{`${bandeja.noLeidas} sin leer`}</Text>}
    <Text style={base.tituloTarjeta}>Estado</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {estados.map(opcion => <Opcion key={opcion.valor} etiqueta={opcion.etiqueta} seleccionada={estado === opcion.valor} deshabilitada={marcando !== null} accion={() => { setEstado(opcion.valor); setPagina(1); }} />)}
    </View>
    <Text style={base.tituloTarjeta}>Tipo</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {tipos.map(opcion => <Opcion key={opcion.valor} etiqueta={opcion.etiqueta} seleccionada={tipo === opcion.valor} deshabilitada={marcando !== null} accion={() => { setTipo(opcion.valor); setPagina(1); }} />)}
    </View>
    {error !== '' && <ErrorCarga mensaje={error} reintentar={recargar} />}
    {cargando && <ActivityIndicator accessibilityLabel="Cargando avisos" />}
    {!error && !cargando && bandeja && <>
      {bandeja.datos.length === 0 && <Text style={base.secundario}>No hay avisos con estos filtros.</Text>}
      {bandeja.datos.map(aviso => <View key={aviso.id} style={base.tarjeta}>
        <Text style={base.tituloTarjeta}>{aviso.titulo}</Text>
        <Text>{aviso.mensaje}</Text>
        <Text style={base.secundario}>{tipos.find(t => t.valor === aviso.tipo)?.etiqueta ?? aviso.tipo} · {new Date(aviso.createdAt).toLocaleDateString('es-MX')} · {aviso.leida ? 'Leído' : 'Sin leer'}</Text>
        {!aviso.leida && <Opcion etiqueta={marcando === aviso.id ? 'Guardando…' : 'Marcar como leído'} etiquetaAccesible={`Marcar como leído: ${aviso.titulo}`} deshabilitada={bloqueado} accion={() => void leer(aviso)} />}
      </View>)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
        <Opcion etiqueta="Anterior" deshabilitada={bloqueado || pagina === 1} accion={() => setPagina(p => p - 1)} />
        <Text accessibilityLiveRegion="polite">Página {pagina} de {Math.max(1, Math.ceil(bandeja.total / POR_PAGINA))}</Text>
        <Opcion etiqueta="Siguiente" deshabilitada={bloqueado || pagina * POR_PAGINA >= bandeja.total} accion={() => setPagina(p => p + 1)} />
      </View>
    </>}
  </Tarjeta>;
}
