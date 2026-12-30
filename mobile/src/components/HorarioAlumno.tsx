import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { api, mensajeDeError } from '../api/client';
import { ErrorCarga, Tarjeta, useBase } from '../screens/comunes';
import { useTemaAlumno } from '../tema-alumno';
import { Text } from './Texto';

type Sesion = { id: number; diaSemana: number; inicio: string; fin: string; materia: string; docente: string | null; salon: string | null };

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Clases semanales del alumno en el ciclo vigente; solo muestra los días con clase. */
export function HorarioAlumno() {
  const base = useBase();
  const { colores } = useTemaAlumno();
  const [sesiones, setSesiones] = useState<Sesion[] | null>(null);
  const [error, setError] = useState('');
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let vigente = true;
    setError('');
    setSesiones(null);
    api.get<Sesion[]>('/horarios/mio')
      .then(({ data }) => { if (vigente) setSesiones(data); })
      .catch((e) => { if (vigente) setError(mensajeDeError(e)); });
    return () => { vigente = false; };
  }, [intento]);

  return (
    <Tarjeta>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>Mi horario</Text>
      {error ? <ErrorCarga mensaje={error} reintentar={() => setIntento((n) => n + 1)} />
        : !sesiones ? <ActivityIndicator accessibilityLabel="Cargando horario" color={colores.enlace} />
          : sesiones.length === 0 ? <Text style={base.secundario}>Tu escuela todavía no publica el horario de tus clases.</Text>
            : DIAS.map((dia, indice) => ({ dia, clases: sesiones.filter((s) => s.diaSemana === indice + 1) }))
              .filter(({ clases }) => clases.length > 0)
              .map(({ dia, clases }) => (
                <View key={dia} style={{ gap: 8, borderTopWidth: 1, borderTopColor: colores.linea, paddingTop: 10 }}>
                  <Text accessibilityRole="header" style={{ color: colores.tinta, fontWeight: '700' }}>{dia}</Text>
                  {clases.map((s) => (
                    <View key={s.id} style={{ flexDirection: 'row', gap: 12 }}>
                      <Text style={[base.secundario, { width: 104 }]}>{s.inicio} a {s.fin}</Text>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ color: colores.tinta }}>{s.materia}</Text>
                        {(s.salon || s.docente) && <Text style={base.secundario}>{[s.salon, s.docente].filter(Boolean).join(' · ')}</Text>}
                      </View>
                    </View>
                  ))}
                </View>
              ))}
    </Tarjeta>
  );
}
