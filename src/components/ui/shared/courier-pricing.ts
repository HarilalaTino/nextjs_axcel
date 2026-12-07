export const COURIER_PROVINCES = [
  'antananarivo',
  'tamatave',
  'fianarantsoa',
  'antsirabe',
  'mahajanga',
  'Antsiranana',
  'toliara',
  'other',
] as const;

export type CourierProvince = (typeof COURIER_PROVINCES)[number];

export const COURIER_COMMUNES = [
  'Alasora',
  'Tanjombato',
  'Andranonahoatra',
  'Bemasoandro',
  'Ampitatafika',
  'Ambohidrapeto',
  'Ankadikely Ilafy',
  'Sabotsy Namehana',
  'Ambohimangakely',
  'Ivato',
  'Talatamaty',
  'Antehiroka',
  'tana I – analakely',
  'tana II - ambanidia',
  'tana III - antaninandro',
  'tana IV - anosy',
  'tana V - ambatomainty',
  'tana VI - ambohimanarina',
] as const;

export type CourierCommune = (typeof COURIER_COMMUNES)[number];

export const COURIER_COMMUNE_REQUIRED_SLUGS = [
  'birth-certificate-copy',
  'marriage-certificate',
  'criminal-record-certificate',
] as const;

export function requiresCourierCommune(
  _slug: string,
  province: CourierProvince | null | undefined,
): boolean {
  return province === 'antananarivo';
}

export const COURIER_PROVINCE_UNIT_PRICES: Record<string, Partial<Record<CourierProvince, number>>> = {
  'birth-certificate-copy': {
    tamatave: 49900,
    fianarantsoa: 49900,
    antsirabe: 49900,
    mahajanga: 49900,
    Antsiranana: 49900,
    toliara: 49900,
  },
};
