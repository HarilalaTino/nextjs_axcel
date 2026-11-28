export const COURIER_PROVINCES = [
  'antananarivo',
  'tamatave',
  'fianarantsoa',
  'antsirabe',
  'mahajanga',
  'antiranana',
  'toliara',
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
] as const;

export type CourierCommune = (typeof COURIER_COMMUNES)[number];

export const COURIER_COMMUNE_REQUIRED_SLUGS = [
  'birth-certificate-copy',
  'marriage-certificate',
  'criminal-record-certificate',
] as const;

export function requiresCourierCommune(
  slug: string,
  province: CourierProvince | null | undefined,
): boolean {
  return (
    province === 'antananarivo'
    && (COURIER_COMMUNE_REQUIRED_SLUGS as readonly string[]).includes(slug)
  );
}

export const COURIER_PROVINCE_UNIT_PRICES: Record<string, Partial<Record<CourierProvince, number>>> = {
  'birth-certificate-copy': {
    tamatave: 49900,
    fianarantsoa: 49900,
    antsirabe: 49900,
    mahajanga: 49900,
    antiranana: 49900,
    toliara: 49900,
  },
};
