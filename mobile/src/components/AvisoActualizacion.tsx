import { useCallback, useState } from 'react';
import { Platform, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { version } from '../../package.json';
import { api } from '../api/client';
import { hayActualizacion } from '../utils/version-publicada';
import { useBase } from '../screens/comunes';
import { Text } from './Texto';

export function AvisoActualizacion() {
  const base = useBase();
  const [publicada, setPublicada] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    let vigente = true;
    setPublicada(null);
    if (Platform.OS === 'android' || Platform.OS === 'ios') {
      const plataforma = Platform.OS;
      void api.get<{ android: string | null; ios: string | null }>('/health/versiones')
        .then(({ data }) => {
          const valor = data?.[plataforma];
          if (vigente && typeof valor === 'string' && hayActualizacion(version, valor)) setPublicada(valor);
        })
        .catch(() => { /* Un aviso opcional no interrumpe el uso ni la sesión. */ });
    }
    return () => { vigente = false; };
  }, []));
  if (!publicada) return null;
  return <View style={base.tarjeta} accessibilityLiveRegion="polite">
    <Text accessibilityRole="header" style={base.tituloTarjeta}>Actualización disponible</Text>
    <Text style={base.secundario}>Versión publicada {publicada}. Consulta {Platform.OS === 'android' ? 'Google Play' : 'App Store'} para actualizar la aplicación. Tu versión: {version}.</Text>
  </View>;
}
