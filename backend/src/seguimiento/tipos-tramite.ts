export const TIPOS_TRAMITE = ['CONSTANCIA', 'CORRECCION', 'DOCUMENTO', 'ELIMINACION_CUENTA'] as const;
export type TipoTramite = (typeof TIPOS_TRAMITE)[number];
