import {
  COURIER_COMMUNES,
  COURIER_PROVINCES,
  COURIER_PROVINCE_UNIT_PRICES,
  type CourierCommune,
  type CourierProvince,
} from "./courier-pricing";
import type {
  CourierCartItem,
  CourierDeliveryLocation,
  StoredCourierCheckoutState,
} from "./courier-cart-types";

export const CART_STORAGE_KEY = "axcel-courier-cart";
export const CHECKOUT_STORAGE_KEY = "axcel-courier-checkout";

export const COURIER_PAGE_PATHS = {
  diploma: {
    fr: "/recuperation-diplome-releves",
    en: "/diploma-and-transcript-collection",
  },
  retrieval: {
    fr: "/recuperation-traduction-document",
    en: "/recovery-translation-retrieval",
  },
  other: {
    fr: "/toutes-autres-recuperations-et-certifications",
    en: "/all-other-recoveries-and-certifications",
  },
} as const;

const COURIER_ITEM_PAGES: Record<
  string,
  (typeof COURIER_PAGE_PATHS)[keyof typeof COURIER_PAGE_PATHS]
> = {
  "baccalaureate-degree": COURIER_PAGE_PATHS.diploma,
  "baccalaureate-transcript": COURIER_PAGE_PATHS.diploma,
  "certificate-of-achievement": COURIER_PAGE_PATHS.diploma,
  "licence-degree": COURIER_PAGE_PATHS.diploma,
  "masters-degree": COURIER_PAGE_PATHS.diploma,
  "birth-certificate-copy": COURIER_PAGE_PATHS.retrieval,
  "birth-certificate-translation": COURIER_PAGE_PATHS.retrieval,
  "marriage-certificate": COURIER_PAGE_PATHS.retrieval,
  "marriage-certificate-translation": COURIER_PAGE_PATHS.retrieval,
  "criminal-record-certificate": COURIER_PAGE_PATHS.retrieval,
  "national-id-certification": COURIER_PAGE_PATHS.retrieval,
  "nationality-certificate-retrieval": COURIER_PAGE_PATHS.retrieval,
  "recent-commercial-register-extract": COURIER_PAGE_PATHS.retrieval,
  "recuperation-acte-et-document-administratif": COURIER_PAGE_PATHS.retrieval,
  "bank-account-creation": COURIER_PAGE_PATHS.other,
  "sim-card-creation": COURIER_PAGE_PATHS.other,
  "fop-equivalence-retrieval": COURIER_PAGE_PATHS.other,
  "certificate-of-market-authorization": COURIER_PAGE_PATHS.other,
  "vehicle-registration-card-change": COURIER_PAGE_PATHS.other,
  "vehicle-mutation": COURIER_PAGE_PATHS.other,
  "administrative-procedures-for-automobiles": COURIER_PAGE_PATHS.other,
};

export function getCourierItemHref(slug: string, pathname: string) {
  const page = COURIER_ITEM_PAGES[slug];
  if (!page) return undefined;
  const locale = pathname.split("/")[1] === "en" ? "en" : "fr";
  return `/${locale}${page[locale]}`;
}

export function getItemTotal(
  item: CourierCartItem,
  province: CourierProvince,
): number | null {
  if (item.pricesByQuantity)
    return item.pricesByQuantity[item.quantity] ?? null;
  const unitPrice =
    item.unitPricesByProvince?.[province] ??
    COURIER_PROVINCE_UNIT_PRICES[item.slug]?.[province] ??
    item.unitPriceAr;
  if (unitPrice === undefined) return null;
  const additionalUnitPrice =
    item.additionalUnitPriceAr ?? unitPrice;
  return (
    (item.fixedFeeAr ?? 0) +
    unitPrice +
    additionalUnitPrice * (item.quantity - 1)
  );
}

export function getItemProvince(item: CourierCartItem): CourierProvince {
  return item.province ?? "antananarivo";
}

export function formatPrice(price: number): string {
  return `${price.toLocaleString("fr-FR")} Ar`;
}

export const COURIER_DELIVERY_MAP_CENTERS: Record<
  CourierProvince,
  CourierDeliveryLocation
> = {
  antananarivo: { latitude: -18.8792, longitude: 47.5079 },
  tamatave: { latitude: -18.1492, longitude: 49.4023 },
  fianarantsoa: { latitude: -21.4536, longitude: 47.0857 },
  antsirabe: { latitude: -19.8659, longitude: 47.0333 },
  mahajanga: { latitude: -15.7167, longitude: 46.3167 },
  Antsiranana: { latitude: -12.2787, longitude: 49.2917 },
  toliara: { latitude: -23.3515, longitude: 43.6855 },
  other: { latitude: -18.8792, longitude: 47.5079 },
};

export function locationToWorldPixels(
  location: CourierDeliveryLocation,
  zoom: number,
) {
  const worldSize = 256 * 2 ** zoom;
  const latitude = Math.max(-85.0511, Math.min(85.0511, location.latitude));
  const sinLatitude = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((location.longitude + 180) / 360) * worldSize,
    y:
      (0.5 -
        Math.log((1 + sinLatitude) / (1 - sinLatitude)) / (4 * Math.PI)) *
      worldSize,
  };
}

export function worldPixelsToLocation(
  x: number,
  y: number,
  zoom: number,
): CourierDeliveryLocation {
  const worldSize = 256 * 2 ** zoom;
  const normalizedX = ((x % worldSize) + worldSize) % worldSize;
  const normalizedY = Math.max(0, Math.min(worldSize, y));
  const longitude = (normalizedX / worldSize) * 360 - 180;
  const radians = Math.PI - (2 * Math.PI * normalizedY) / worldSize;
  return {
    latitude: (Math.atan(Math.sinh(radians)) * 180) / Math.PI,
    longitude,
  };
}

export function isCartItem(value: unknown): value is CourierCartItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Partial<CourierCartItem>;
  return (
    typeof item.slug === "string" &&
    typeof item.label === "string" &&
    (item.href === undefined ||
      (typeof item.href === "string" &&
        item.href.startsWith("/") &&
        !item.href.startsWith("//"))) &&
    typeof item.quantity === "number" &&
    item.quantity >= 1 &&
    typeof item.quantityAware === "boolean" &&
    (item.unitPriceAr === undefined || typeof item.unitPriceAr === "number") &&
    (item.additionalUnitPriceAr === undefined ||
      typeof item.additionalUnitPriceAr === "number") &&
    (item.fixedFeeAr === undefined || typeof item.fixedFeeAr === "number") &&
    (item.unitPricesByProvince === undefined ||
      (typeof item.unitPricesByProvince === "object" &&
        item.unitPricesByProvince !== null &&
        Object.values(item.unitPricesByProvince).every(
          (price) => typeof price === "number",
        ))) &&
    (item.price === undefined || typeof item.price === "string") &&
    (item.pricesByQuantity === undefined ||
      (typeof item.pricesByQuantity === "object" &&
        item.pricesByQuantity !== null &&
        Object.values(item.pricesByQuantity).every(
          (price) => typeof price === "number",
        ))) &&
    (item.province === undefined ||
      item.province === null ||
      (typeof item.province === "string" &&
        COURIER_PROVINCES.includes(item.province as CourierProvince))) &&
    (item.commune === undefined ||
      item.commune === null ||
      (typeof item.commune === "string" &&
        COURIER_COMMUNES.includes(item.commune as CourierCommune)))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeCourierCheckoutState(value: unknown): unknown {
  if (!isRecord(value) || !isRecord(value.contactDetails)) return value;
  const contactDetails = value.contactDetails;
  if (
    typeof contactDetails.fullName === "string" ||
    typeof contactDetails.nom !== "string"
  ) {
    return value;
  }
  return {
    ...value,
    contactDetails: {
      ...contactDetails,
      fullName: contactDetails.nom,
    },
  };
}

export function isCourierCheckoutState(
  value: unknown,
): value is StoredCourierCheckoutState {
  if (!isRecord(value)) return false;
  const contactDetails = value.contactDetails;
  const delivery = value.delivery;
  const deliveryLocation = value.deliveryLocation;
  return (
    isRecord(contactDetails) &&
    ["fullName", "phone", "whatsapp", "email"].every(
      (field) => typeof contactDetails[field] === "string",
    ) &&
    (value.paymentMethod === "" ||
      value.paymentMethod === "mvola" ||
      value.paymentMethod === "orange-money") &&
    typeof value.paymentReference === "string" &&
    Array.isArray(value.validatedCheckoutSteps) &&
    value.validatedCheckoutSteps.every(
      (step) => step === 0 || step === 1 || step === 2 || step === 3,
    ) &&
    (value.deliveryStep === "contact" || value.deliveryStep === "delivery") &&
    (deliveryLocation === null ||
      (isRecord(deliveryLocation) &&
        typeof deliveryLocation.latitude === "number" &&
        Number.isFinite(deliveryLocation.latitude) &&
        deliveryLocation.latitude >= -90 &&
        deliveryLocation.latitude <= 90 &&
        typeof deliveryLocation.longitude === "number" &&
        Number.isFinite(deliveryLocation.longitude) &&
        deliveryLocation.longitude >= -180 &&
        deliveryLocation.longitude <= 180)) &&
    isRecord(delivery) &&
    typeof delivery.startTime === "string" &&
    typeof delivery.endTime === "string" &&
    (delivery.contactType === "self" || delivery.contactType === "other") &&
    typeof delivery.contactName === "string" &&
    typeof delivery.contactPhone === "string" &&
    typeof delivery.contactEmail === "string" &&
    (delivery.building === undefined ||
      (typeof delivery.building === "string" &&
        delivery.building.length <= 120)) &&
    (delivery.landmark === undefined ||
      (typeof delivery.landmark === "string" &&
        delivery.landmark.length <= 200)) &&
    (delivery.nickname === undefined ||
      (typeof delivery.nickname === "string" &&
        delivery.nickname.length <= 80)) &&
    typeof delivery.message === "string"
  );
}
