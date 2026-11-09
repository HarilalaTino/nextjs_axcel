export const COURIER_PROVINCES = [
  'antananarivo',
  'tamatave',
  'fianarantsoa',
  'antsirabe',
  'mahajanga',
  'diego',
  'toliara',
] as const;

export type CourierProvince = (typeof COURIER_PROVINCES)[number];

export const ANTANANARIVO_ARRONDISSEMENTS = [
  'tana1',
  'tana2',
  'tana3',
  'tana4',
  'tana5',
  'tana6',
] as const;

export type AntananarivoArrondissement = (typeof ANTANANARIVO_ARRONDISSEMENTS)[number];

export const COURIER_PROVINCE_UNIT_PRICES: Record<string, Partial<Record<CourierProvince, number>>> = {
  'birth-certificate-copy': {
    tamatave: 49900,
    fianarantsoa: 49900,
    antsirabe: 49900,
    mahajanga: 49900,
    diego: 49900,
    toliara: 49900,
  },
};
