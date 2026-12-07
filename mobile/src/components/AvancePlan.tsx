import { useState } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { api, mensajeDeError } from '../api/client';
import { Text } from './Texto';
import { useBase } from '../screens/comunes';

type Plan = {
  carrera: string;
  version: string;
  acreditadas: number | null;
  materias: {
    periodo: number | null;
    nombre: string;
    estado: string;
    creditos: number | null;
    resolucionRegistrada: boolean;
  }[];
};
export function AvancePlan() {
  const base = useBase();
  const [planes, setPlanes] = useState<Plan[] | null>(null),
    [error, setError] = useState(''),
    [ocupado, setOcupado] = useState(false);
  async function cargar() {
    setOcupado(true);
    setError('');
    try {
      const { data } = await api.get<Plan[]>('/academico/control-curricular/mi-avance');
      setPlanes(data);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <View style={base.tarjeta}>
      <TouchableOpacity accessibilityRole="button" disabled={ocupado} onPress={cargar}>
        <Text style={base.tituloTarjeta}>{ocupado ? 'Consultando…' : 'Consultar avance del plan'}</Text>
      </TouchableOpacity>
      {error && <Text>{error}</Text>}
      {planes?.length === 0 && <Text>Sin distribución curricular disponible.</Text>}
      {planes?.map((p) => (
        <View key={p.carrera + p.version}>
          <Text>
            {p.carrera} · {p.version}
          </Text>
          <Text>
            {p.acreditadas ?? p.materias.filter((m) => m.estado === 'Evaluación final publicada').length} de{' '}
            {p.materias.length} materias{' '}
            {p.acreditadas === null ? 'con evaluación final publicada' : 'acreditadas'}
          </Text>
          {p.materias.map((m, i) => (
            <Text key={i}>
              {m.periodo ? 'Periodo ' + m.periodo + ' · ' : ''}
              {m.nombre}
              {m.creditos !== null ? ' · ' + m.creditos + ' créditos' : ''} · {m.estado}
              {m.resolucionRegistrada && m.estado !== 'Resolución registrada'
                ? ' · Resolución registrada'
                : ''}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}
