"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CloudUpload,
  Eye,
  FileText,
  Info,
  MapPin,
  MessageSquareText,
  Minus,
  MoveRight,
  Plus,
  Search,
  Satellite,
  Map,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import ReCAPTCHA from "react-google-recaptcha";
import NextLink from "next/link";
import { Link } from "@/i18n/navigation";
import {
  COURIER_COMMUNES,
  COURIER_PROVINCES,
  COURIER_PROVINCE_UNIT_PRICES,
  requiresCourierCommune,
  type CourierCommune,
  type CourierProvince,
} from "./courier-pricing";

const CART_STORAGE_KEY = "axcel-courier-cart";
const CHECKOUT_STORAGE_KEY = "axcel-courier-checkout";
const SOURCE_DATABASE_NAME = "axcel-courier-cart-files";
const SOURCE_STORE_NAME = "source-documents";
const SOURCE_MAX_FILE_SIZE = 5 * 1024 * 1024;
const SOURCE_MAX_TOTAL_FILE_SIZE = 25 * 1024 * 1024;
const SOURCE_ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "application/pdf",
]);

export type CourierSourceDocument = {
  id: string;
  name: string;
  size: number;
};

type CourierDeliveryLocation = {
  latitude: number;
  longitude: number;
};

type CourierPlaceSearchResult = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
};

type CourierDeliveryDetails = {
  startTime: string;
  endTime: string;
  contactType: "self" | "other";
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  building: string;
  landmark: string;
  nickname: string;
  message: string;
};

type StoredCourierDeliveryDetails = Omit<
  CourierDeliveryDetails,
  "building" | "landmark" | "nickname"
> &
  Partial<Pick<CourierDeliveryDetails, "building" | "landmark" | "nickname">>;

const EMPTY_COURIER_DELIVERY_DETAILS: CourierDeliveryDetails = {
  startTime: "",
  endTime: "",
  contactType: "self",
  contactName: "",
  contactPhone: "",
  contactEmail: "",
  building: "",
  landmark: "",
  nickname: "",
  message: "",
};

type StoredCourierSourceDocument = CourierSourceDocument & {
  slug: string;
  file: Blob;
};

class SourceDocumentLimitError extends Error {
  constructor() {
    super("Total source document size limit exceeded");
    this.name = "SourceDocumentLimitError";
  }
}

let sourceDatabasePromise: Promise<IDBDatabase> | null = null;

function getSourceDatabase(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.reject(new Error("IndexedDB is unavailable"));
  }

  if (!sourceDatabasePromise) {
    sourceDatabasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = window.indexedDB.open(SOURCE_DATABASE_NAME, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(SOURCE_STORE_NAME)) {
          const store = database.createObjectStore(SOURCE_STORE_NAME, {
            keyPath: "id",
          });
          store.createIndex("slug", "slug", { unique: false });
        }
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () =>
        reject(
          request.error ?? new Error("Unable to open source document storage"),
        );
    }).catch((error: unknown) => {
      sourceDatabasePromise = null;
      throw error;
    });
  }

  return sourceDatabasePromise;
}

function transactionCompletion(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        transaction.error ?? new Error("Source document transaction aborted"),
      );
    transaction.onerror = () =>
      reject(
        transaction.error ?? new Error("Source document transaction failed"),
      );
  });
}

async function getAllSourceDocuments(): Promise<StoredCourierSourceDocument[]> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readonly");
  const completed = transactionCompletion(transaction);
  const request = transaction
    .objectStore(SOURCE_STORE_NAME)
    .getAll() as IDBRequest<StoredCourierSourceDocument[]>;
  const documents = await new Promise<StoredCourierSourceDocument[]>(
    (resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("Unable to load source documents"));
    },
  );
  await completed;
  return documents;
}

async function getSourceDocument(
  id: string,
): Promise<StoredCourierSourceDocument | undefined> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readonly");
  const completed = transactionCompletion(transaction);
  const request = transaction
    .objectStore(SOURCE_STORE_NAME)
    .get(id) as IDBRequest<StoredCourierSourceDocument | undefined>;
  const document = await new Promise<StoredCourierSourceDocument | undefined>(
    (resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("Unable to load source document"));
    },
  );
  await completed;
  return document;
}

export async function getCourierSourceFiles() {
  const documents = await getAllSourceDocuments();
  return documents.map(({ slug, name, file }) => ({ slug, name, file }));
}

async function saveSourceDocuments(
  slug: string,
  files: File[],
): Promise<CourierSourceDocument[]> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readwrite");
  const completed = transactionCompletion(transaction);
  const store = transaction.objectStore(SOURCE_STORE_NAME);
  const existingDocumentsRequest = store.getAll() as IDBRequest<
    StoredCourierSourceDocument[]
  >;
  const documents = files.map((file) => ({
    id: crypto.randomUUID(),
    slug,
    name: file.name,
    size: file.size,
    file,
  }));
  let exceedsTotalLimit = false;
  existingDocumentsRequest.onsuccess = () => {
    const currentTotalSize = existingDocumentsRequest.result.reduce(
      (total, document) => total + document.size,
      0,
    );
    const newTotalSize =
      currentTotalSize +
      documents.reduce((total, document) => total + document.size, 0);
    if (newTotalSize > SOURCE_MAX_TOTAL_FILE_SIZE) {
      exceedsTotalLimit = true;
      transaction.abort();
      return;
    }
    documents.forEach((document) => store.add(document));
  };
  try {
    await completed;
  } catch (error) {
    if (exceedsTotalLimit) throw new SourceDocumentLimitError();
    throw error;
  }
  return documents.map(({ id, name, size }) => ({ id, name, size }));
}

async function deleteSourceDocument(id: string): Promise<void> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readwrite");
  const completed = transactionCompletion(transaction);
  transaction.objectStore(SOURCE_STORE_NAME).delete(id);
  await completed;
}

async function deleteItemSourceDocuments(slug: string): Promise<void> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readwrite");
  const completed = transactionCompletion(transaction);
  const store = transaction.objectStore(SOURCE_STORE_NAME);
  const request = store.index("slug").getAllKeys(slug);
  const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Unable to find source documents"));
  });
  keys.forEach((key) => store.delete(key));
  await completed;
}

async function clearSourceDocuments(): Promise<void> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readwrite");
  const completed = transactionCompletion(transaction);
  transaction.objectStore(SOURCE_STORE_NAME).clear();
  await completed;
}

export type CourierCartItem = {
  slug: string;
  label: string;
  href?: string;
  quantity: number;
  quantityAware: boolean;
  unitPriceAr?: number;
  unitPricesByProvince?: Partial<Record<CourierProvince, number>>;
  pricesByQuantity?: Record<number, number>;
  price?: string;
  province?: CourierProvince | null;
  commune?: CourierCommune | null;
};

const COURIER_PAGE_PATHS = {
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
};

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

function getCourierItemHref(slug: string, pathname: string): string | undefined {
  const page = COURIER_ITEM_PAGES[slug];
  if (!page) return undefined;

  const locale = pathname.split("/")[1] === "en" ? "en" : "fr";
  return `/${locale}${page[locale]}`;
}

function CourierCartItemLabel({
  item,
  pathname,
}: {
  item: CourierCartItem;
  pathname: string;
}) {
  const href = item.href ?? getCourierItemHref(item.slug, pathname);
  if (!href) return item.label;

  return (
    <NextLink
      href={href}
      className="transition hover:text-secondary hover:underline"
    >
      {item.label}
    </NextLink>
  );
}

type CourierContactDetails = {
  nom: string;
  phone: string;
  whatsapp: string;
  email: string;
};

type CourierPaymentMethod = "" | "mvola" | "orange-money";
type CourierCheckoutStep = 0 | 1 | 2 | 3;
type CourierDeliveryStep = "contact" | "delivery";

const EMPTY_COURIER_CONTACT_DETAILS: CourierContactDetails = {
  nom: "",
  phone: "",
  whatsapp: "",
  email: "",
};

type StoredCourierCheckoutState = {
  contactDetails: CourierContactDetails;
  paymentMethod: CourierPaymentMethod;
  paymentReference: string;
  validatedCheckoutSteps: CourierCheckoutStep[];
  deliveryStep: CourierDeliveryStep;
  deliveryLocation: CourierDeliveryLocation | null;
  delivery: StoredCourierDeliveryDetails;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCourierCheckoutState(
  value: unknown,
): value is StoredCourierCheckoutState {
  if (!isRecord(value)) return false;
  const contactDetails = value.contactDetails;
  const delivery = value.delivery;
  const deliveryLocation = value.deliveryLocation;

  return (
    isRecord(contactDetails) &&
    ["nom", "phone", "whatsapp", "email"].every(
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
      (typeof delivery.building === "string" && delivery.building.length <= 120)) &&
    (delivery.landmark === undefined ||
      (typeof delivery.landmark === "string" && delivery.landmark.length <= 200)) &&
    (delivery.nickname === undefined ||
      (typeof delivery.nickname === "string" && delivery.nickname.length <= 80)) &&
    typeof delivery.message === "string"
  );
}

function CourierCheckoutBreadcrumbs({
  activeStep,
  validatedSteps,
  onNavigateToContact,
  onNavigateToDelivery,
}: {
  activeStep: number;
  validatedSteps: CourierCheckoutStep[];
  onNavigateToContact?: () => void;
  onNavigateToDelivery?: () => void;
}) {
  const t = useTranslations("CourierCart");
  const steps = [
    { label: t("checkoutCart"), href: "/panier-coursier" },
    { label: t("paymentTitle"), href: "/panier-coursier/paiement" },
    { label: t("registrationTitle"), href: "/panier-coursier/coordonnees" },
    { label: t("deliveryTitle"), href: "/panier-coursier/coordonnees" },
  ] as const;

  return (
    <nav
      aria-label={t("checkoutProgress")}
      className="mb-6 -mx-4 overflow-x-auto px-4 sm:mx-0 sm:overflow-visible sm:px-0"
    >
      <ol className="flex w-max min-w-full flex-nowrap items-center gap-x-2 gap-y-2 text-sm sm:flex-wrap">
        {steps.map((step, index) => {
          const label = `${index + 1}. ${step.label}`;
          const isCurrent = index === activeStep;
          const isPrevious = index < activeStep;
          const isValidated = validatedSteps.some(
            (validatedStep) => validatedStep === index,
          );
          const isNavigable = isPrevious || isValidated;
          const navigateToStep =
            index === 2
              ? onNavigateToContact
              : index === 3
                ? onNavigateToDelivery
                : undefined;
          const isInternalStepNavigation =
            (index === 2 || index === 3) && activeStep >= 2 && navigateToStep;
          const stepClassName = isCurrent
            ? "rounded-full bg-primary px-3 py-1.5 font-semibold text-white"
            : isNavigable
              ? "font-semibold text-secondary underline underline-offset-4"
              : "text-slate-400";

          return (
            <li
              key={`${step.href}-${index}`}
              className="flex shrink-0 items-center gap-2"
            >
              {index > 0 && (
                <MoveRight
                  aria-hidden="true"
                  className="h-4 w-4 text-slate-300"
                />
              )}
              {isCurrent ? (
                <span aria-current="step" className={stepClassName}>
                  {label}
                </span>
              ) : isInternalStepNavigation ? (
                <button
                  type="button"
                  onClick={navigateToStep}
                  className={stepClassName}
                >
                  {label}
                </button>
              ) : isNavigable ? (
                <Link
                  href={step.href}
                  onClick={navigateToStep}
                  className={stepClassName}
                >
                  {label}
                </Link>
              ) : (
                <span aria-disabled="true" className={stepClassName}>
                  {label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

type CourierCartContextValue = {
  items: CourierCartItem[];
  contactDetails: CourierContactDetails;
  setContactDetails: Dispatch<SetStateAction<CourierContactDetails>>;
  paymentMethod: CourierPaymentMethod;
  setPaymentMethod: Dispatch<SetStateAction<CourierPaymentMethod>>;
  paymentReference: string;
  setPaymentReference: Dispatch<SetStateAction<string>>;
  validatedCheckoutSteps: CourierCheckoutStep[];
  validateCheckoutStep: (step: CourierCheckoutStep) => void;
  invalidateCheckoutStepsFrom: (step: CourierCheckoutStep) => void;
  deliveryStep: CourierDeliveryStep;
  setDeliveryStep: Dispatch<SetStateAction<CourierDeliveryStep>>;
  deliveryLocation: CourierDeliveryLocation | null;
  setDeliveryLocation: Dispatch<
    SetStateAction<CourierDeliveryLocation | null>
  >;
  delivery: CourierDeliveryDetails;
  setDelivery: Dispatch<SetStateAction<CourierDeliveryDetails>>;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  isHydrated: boolean;
  setItemProvince: (slug: string, province: CourierProvince | null) => void;
  setItemCommune: (slug: string, commune: CourierCommune | null) => void;
  sourceDocuments: Record<string, CourierSourceDocument[]>;
  sourceStorageError: boolean;
  addItem: (item: CourierCartItem) => void;
  removeItem: (slug: string) => void;
  updateQuantity: (slug: string, quantity: number) => void;
  addSourceDocuments: (slug: string, files: File[]) => Promise<void>;
  removeSourceDocument: (slug: string, id: string) => Promise<void>;
  clearCart: () => Promise<void>;
};

const CourierCartContext = createContext<CourierCartContextValue | null>(null);

const isCartItem = (value: unknown): value is CourierCartItem => {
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
};

export function useCourierCart() {
  const cart = useContext(CourierCartContext);
  if (!cart)
    throw new Error("useCourierCart must be used within a CourierCartProvider");
  return cart;
}

function getItemTotal(
  item: CourierCartItem,
  province: CourierProvince,
): number | null {
  if (item.pricesByQuantity)
    return item.pricesByQuantity[item.quantity] ?? null;
  const unitPrice =
    item.unitPricesByProvince?.[province] ??
    COURIER_PROVINCE_UNIT_PRICES[item.slug]?.[province] ??
    item.unitPriceAr;
  return unitPrice === undefined ? null : unitPrice * item.quantity;
}

function getItemProvince(item: CourierCartItem): CourierProvince {
  return item.province ?? "antananarivo";
}

function formatPrice(price: number): string {
  return `${price.toLocaleString("fr-FR")} Ar`;
}

const COURIER_DELIVERY_MAP_CENTERS: Record<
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

function getGoogleMapsLocationUrl(location: CourierDeliveryLocation) {
  const latitude = location.latitude.toFixed(6);
  const longitude = location.longitude.toFixed(6);
  return `https://www.google.com/maps/search/?api=1&query=${latitude}%2C${longitude}`;
}

function locationToWorldPixels(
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

function worldPixelsToLocation(
  x: number,
  y: number,
  zoom: number,
): CourierDeliveryLocation {
  const worldSize = 256 * 2 ** zoom;
  const normalizedX = ((x % worldSize) + worldSize) % worldSize;
  const normalizedY = Math.max(0, Math.min(worldSize, y));
  const longitude = (normalizedX / worldSize) * 360 - 180;
  const radians = Math.PI - (2 * Math.PI * normalizedY) / worldSize;
  const latitude = (Math.atan(Math.sinh(radians)) * 180) / Math.PI;
  return { latitude, longitude };
}

function CourierDeliveryMap({
  province,
  value,
  onSelect,
}: {
  province: CourierProvince;
  value: CourierDeliveryLocation | null;
  onSelect: (location: CourierDeliveryLocation) => void;
}) {
  const t = useTranslations("CourierCart");
  const mapRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    centerX: number;
    centerY: number;
  } | null>(null);
  const [center, setCenter] = useState(
    COURIER_DELIVERY_MAP_CENTERS[province],
  );
  const [zoom, setZoom] = useState(14);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [mapLoadError, setMapLoadError] = useState(false);
  const [mapType, setMapType] = useState<"street" | "satellite">("street");
  const [placeSearchQuery, setPlaceSearchQuery] = useState("");
  const [placeSearchResults, setPlaceSearchResults] = useState<
    CourierPlaceSearchResult[]
  >([]);
  const [placeSearchMessage, setPlaceSearchMessage] = useState<
    "error" | "empty" | null
  >(null);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const searchAbortControllerRef = useRef<AbortController | null>(null);
  const centerPixels = locationToWorldPixels(center, zoom);
  const centerTileX = Math.floor(centerPixels.x / 256);
  const centerTileY = Math.floor(centerPixels.y / 256);
  const tileCount = 2 ** zoom;
  const tiles = [];

  for (let yOffset = -2; yOffset <= 2; yOffset += 1) {
    for (let xOffset = -2; xOffset <= 2; xOffset += 1) {
      const tileX = centerTileX + xOffset;
      const tileY = centerTileY + yOffset;
      if (tileY < 0 || tileY >= tileCount) continue;
      const wrappedTileX = ((tileX % tileCount) + tileCount) % tileCount;
      tiles.push({
        key: `${zoom}-${tileX}-${tileY}`,
        src:
          mapType === "street"
            ? `https://tile.openstreetmap.org/${zoom}/${wrappedTileX}/${tileY}.png`
            : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${tileY}/${wrappedTileX}`,
        left: tileX * 256 - centerPixels.x,
        top: tileY * 256 - centerPixels.y,
      });
    }
  }

  useEffect(
    () => () => searchAbortControllerRef.current?.abort(),
    [],
  );

  const handlePlaceSearch = async () => {
    const query = placeSearchQuery.trim();
    if (!query) return;

    searchAbortControllerRef.current?.abort();
    const controller = new AbortController();
    searchAbortControllerRef.current = controller;
    setIsSearchingPlaces(true);
    setPlaceSearchMessage(null);
    setPlaceSearchResults([]);

    try {
      const params = new URLSearchParams({
        format: "jsonv2",
        limit: "5",
        q: query,
      });
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        { signal: controller.signal },
      );
      if (!response.ok) throw new Error("Place search request failed");

      const results: CourierPlaceSearchResult[] = await response.json();
      if (searchAbortControllerRef.current !== controller) return;
      setPlaceSearchResults(results);
      if (results.length === 0) setPlaceSearchMessage("empty");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (searchAbortControllerRef.current === controller) {
        setPlaceSearchMessage("error");
      }
    } finally {
      if (searchAbortControllerRef.current === controller) {
        setIsSearchingPlaces(false);
      }
    }
  };

  const selectPlace = (result: CourierPlaceSearchResult) => {
    const location = {
      latitude: Number(result.lat),
      longitude: Number(result.lon),
    };
    if (!Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
      setPlaceSearchMessage("error");
      return;
    }
    setCenter(location);
    setZoom(16);
    onSelect(location);
    setPlaceSearchResults([]);
    setPlaceSearchQuery(result.display_name);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStartRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      centerX: centerPixels.x,
      centerY: centerPixels.y,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setDragOffset({
      x: event.clientX - drag.clientX,
      y: event.clientY - drag.clientY,
    });
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    const mapBounds = mapRef.current?.getBoundingClientRect();
    if (!drag || !mapBounds || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.clientX;
    const deltaY = event.clientY - drag.clientY;
    dragStartRef.current = null;
    setDragOffset({ x: 0, y: 0 });

    if (Math.hypot(deltaX, deltaY) < 4) {
      onSelect(
        worldPixelsToLocation(
          drag.centerX + event.clientX - mapBounds.left - mapBounds.width / 2,
          drag.centerY + event.clientY - mapBounds.top - mapBounds.height / 2,
          zoom,
        ),
      );
      return;
    }

    setCenter(
      worldPixelsToLocation(
        drag.centerX - deltaX,
        drag.centerY - deltaY,
        zoom,
      ),
    );
  };

  const selectedPixels = value
    ? locationToWorldPixels(value, zoom)
    : null;

  return (
    <div className="space-y-3">
      <div
        className="flex max-w-3xl gap-2"
        role="search"
      >
        <label htmlFor="courier-place-search" className="sr-only">
          {t("searchPlace")}
        </label>
        <input
          id="courier-place-search"
          type="search"
          value={placeSearchQuery}
          onChange={(event) => {
            searchAbortControllerRef.current?.abort();
            searchAbortControllerRef.current = null;
            setIsSearchingPlaces(false);
            setPlaceSearchQuery(event.target.value);
            setPlaceSearchMessage(null);
            setPlaceSearchResults([]);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void handlePlaceSearch();
            }
          }}
          placeholder={t("searchPlacePlaceholder")}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
        />
        <button
          type="button"
          onClick={() => void handlePlaceSearch()}
          disabled={isSearchingPlaces || !placeSearchQuery.trim()}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          {isSearchingPlaces ? t("searchingPlaces") : t("searchPlace")}
        </button>
      </div>
      {placeSearchMessage && (
        <p
          role={placeSearchMessage === "error" ? "alert" : "status"}
          className={`max-w-3xl text-sm ${
            placeSearchMessage === "error" ? "text-red-600" : "text-slate-600"
          }`}
        >
          {t(
            placeSearchMessage === "error"
              ? "placeSearchError"
              : "placeSearchEmpty",
          )}
        </p>
      )}
      {placeSearchResults.length > 0 && (
        <ul
          aria-label={t("placeSearchResults")}
          className="max-w-3xl divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white"
        >
          {placeSearchResults.map((result) => (
            <li key={result.place_id}>
              <button
                type="button"
                onClick={() => selectPlace(result)}
                className="w-full px-3 py-2 text-left text-sm text-primary hover:bg-slate-50"
              >
                {result.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div
        ref={mapRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragStartRef.current = null;
          setDragOffset({ x: 0, y: 0 });
        }}
        className={`relative h-[360px] w-full max-w-3xl touch-none overflow-hidden rounded-xl border border-slate-300 bg-slate-100 ${
          // eslint-disable-next-line react-hooks/refs
          dragStartRef.current ? "cursor-grabbing" : "cursor-grab"
        }`}
        aria-label={t("deliveryMap")}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)`,
          }}
        >
          {tiles.map((tile) => (
            <img
              key={tile.key}
              src={tile.src}
              alt=""
              draggable={false}
              onError={() => setMapLoadError(true)}
              className="absolute h-64 w-64 max-w-none select-none"
              style={{
                left: `calc(50% + ${tile.left}px)`,
                top: `calc(50% + ${tile.top}px)`,
              }}
            />
          ))}
          {selectedPixels && (
            <span
              className="absolute text-red-600 drop-shadow"
              style={{
                left: `calc(50% + ${selectedPixels.x - centerPixels.x}px)`,
                top: `calc(50% + ${selectedPixels.y - centerPixels.y}px)`,
                transform: "translate(-50%, -100%)",
              }}
            >
              <MapPin className="h-8 w-8 fill-red-100" aria-hidden="true" />
            </span>
          )}
        </div>
        <div
          className="absolute left-3 top-3 z-10 flex overflow-hidden rounded-lg border border-slate-300 bg-white shadow"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setMapType("street")}
            aria-pressed={mapType === "street"}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${
              mapType === "street"
                ? "bg-primary text-white"
                : "text-primary hover:bg-slate-100"
            }`}
          >
            <Map className="h-4 w-4" aria-hidden="true" />
            {t("streetView")}
          </button>
          <button
            type="button"
            onClick={() => setMapType("satellite")}
            aria-pressed={mapType === "satellite"}
            className={`inline-flex items-center gap-1.5 border-l border-slate-200 px-3 py-2 text-xs font-medium ${
              mapType === "satellite"
                ? "bg-primary text-white"
                : "text-primary hover:bg-slate-100"
            }`}
          >
            <Satellite className="h-4 w-4" aria-hidden="true" />
            {t("satelliteView")}
          </button>
        </div>
        <div
          className="absolute right-3 top-3 z-10 flex flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setZoom((current) => Math.min(18, current + 1))}
            disabled={zoom >= 18}
            className="p-2 text-primary hover:bg-slate-100 disabled:opacity-40"
            aria-label={t("zoomIn")}
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((current) => Math.max(5, current - 1))}
            disabled={zoom <= 5}
            className="border-t border-slate-200 p-2 text-primary hover:bg-slate-100 disabled:opacity-40"
            aria-label={t("zoomOut")}
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
        <div
          className="absolute bottom-1 right-1 z-10 rounded bg-white/90 px-1.5 py-0.5 text-[10px] text-slate-700"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            © OpenStreetMap contributors
          </a>
          {mapType === "satellite" && (
            <>
              {" · "}
              <a
                href="https://www.esri.com/en-us/legal/terms/full-master-agreement"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                © Esri, Maxar, Earthstar Geographics
              </a>
            </>
          )}
        </div>
      </div>
      {mapLoadError && (
        <p role="status" className="mt-2 text-sm text-red-600">
          {t("mapLoadError")}
        </p>
      )}
    </div>
  );
}

function CourierCartButton() {
  const {
    items,
    sourceDocuments,
    sourceStorageError,
    addSourceDocuments,
    removeSourceDocument,
    removeItem,
    updateQuantity,
    isCartOpen,
    closeCart,
    toggleCart,
  } = useCourierCart();
  const t = useTranslations("CourierCart");
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const courierPageSuffixes = [
    "/recuperation-diplome-releves",
    "/diploma-and-transcript-collection",
    "/recuperation-traduction-document",
    "/recovery-translation-retrieval",
    "/toutes-autres-recuperations-et-certifications",
    "/all-other-recoveries-and-certifications",
  ];

  if (!courierPageSuffixes.some((suffix) => pathname.endsWith(suffix)))
    return null;

  const total = items.reduce(
    (sum, item) => sum + (getItemTotal(item, getItemProvince(item)) ?? 0),
    0,
  );
  const hasUnpricedItems = items.some(
    (item) => getItemTotal(item, getItemProvince(item)) === null,
  );
  const handleRemove = (slug: string) => {
    removeItem(slug);
    const selectedSlugs = (searchParams.get("type") ?? "")
      .split(",")
      .filter((value) => value && value !== slug);
    const nextParams = new URLSearchParams(searchParams.toString());
    if (selectedSlugs.length > 0) {
      nextParams.set("type", selectedSlugs.join(","));
    } else {
      nextParams.delete("type");
    }
    router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });
  };

  return (
    <div className="fixed bottom-5 left-1/2 right-auto z-50 -translate-x-1/2 sm:left-auto sm:right-18 sm:translate-x-0">
      {isCartOpen && (
        <section
          aria-label={t("title")}
          className="mb-3 w-[min(24rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between bg-primary px-4 py-3 text-white">
            <h2 className="font-semibold">{t("title")}</h2>
            <button
              type="button"
              onClick={closeCart}
              className="rounded p-1 hover:bg-white/10"
              aria-label={t("close")}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500">{t("empty")}</p>
          ) : (
            <>
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto px-4">
                {items.map((item) => (
                  <li key={item.slug} className="flex items-start gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-primary">
                        <CourierCartItemLabel item={item} pathname={pathname} />
                      </p>

                      <label className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        {t("quantity")}
                        <input
                          type="number"
                          min={1}
                          max={item.pricesByQuantity ? 3 : 100}
                          value={item.quantity}
                          onChange={(event) =>
                            updateQuantity(
                              item.slug,
                              Number(event.target.value),
                            )
                          }
                          className="w-16 rounded border border-slate-200 px-2 py-1 text-center text-primary"
                        />
                      </label>
                      <p className="mt-1 text-xs font-medium text-slate-600">
                        {getItemTotal(item, getItemProvince(item)) === null
                          ? item.price || t("priceToBeProvided")
                          : formatPrice(
                              getItemTotal(item, getItemProvince(item))!,
                            )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(item.slug)}
                      className="rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      aria-label={`${t("remove")} ${item.label}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex justify-between gap-3 text-sm font-bold text-primary">
                  <span>{t("total")}</span>
                  <span>{formatPrice(total)}</span>
                </div>
                {hasUnpricedItems && (
                  <p className="mt-1 text-right text-xs text-slate-500">
                    {t("excludingUnpricedItems")}
                  </p>
                )}
              </div>
            </>
          )}
          <div className="border-t border-slate-200 px-4 py-3">
            <Link
              href="/panier-coursier"
              className="block rounded-lg bg-primary px-3 py-2 text-center text-sm font-semibold text-white transition hover:bg-primary/90"
            >
              {t("viewCart")}
            </Link>
          </div>
        </section>
      )}
      <button
        type="button"
        onClick={toggleCart}
        className="ml-auto flex items-center gap-2 rounded-full bg-secondary px-4 py-3 font-semibold text-white shadow-lg transition hover:bg-secondary/90"
        aria-expanded={isCartOpen}
        aria-label={`${t("title")} (${items.length})`}
      >
        <FileText className="h-5 w-5" />
        <span>{t("title")}</span>
        <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-1 text-xs font-bold text-secondary">
          {items.length}
        </span>
      </button>
    </div>
  );
}

export function CourierCartDetails({
  view = "cart",
}: {
  view?: "cart" | "registration";
}) {
  const {
    items,
    contactDetails,
    setContactDetails,
    paymentMethod,
    paymentReference,
    validatedCheckoutSteps,
    validateCheckoutStep,
    invalidateCheckoutStepsFrom,
    deliveryStep,
    setDeliveryStep,
    deliveryLocation,
    setDeliveryLocation,
    delivery,
    setDelivery,
    setItemProvince,
    setItemCommune,
    sourceDocuments,
    sourceStorageError,
    addSourceDocuments,
    removeSourceDocument,
    removeItem,
    updateQuantity,
    clearCart,
    isHydrated,
  } = useCourierCart();
  const t = useTranslations("CourierCart");
  const quoteT = useTranslations("QuotePage");
  const globalTranslation = useTranslations("Global");
  const pathname = usePathname();
  const router = useRouter();
  const form = contactDetails;
  const setForm = setContactDetails;

  const total = items.reduce(
    (sum, item) => sum + (getItemTotal(item, getItemProvince(item)) ?? 0),
    0,
  );
  const hasUnpricedItems = items.some(
    (item) => getItemTotal(item, getItemProvince(item)) === null,
  );
  const hasCommuneItems = items.some((item) =>
    requiresCourierCommune(item.slug, item.province),
  );
  const missingSourceDocumentSlugs = items
    .filter((item) => !sourceDocuments[item.slug]?.length)
    .map((item) => item.slug);
  const missingCourierLocationSlugs = items
    .filter(
      (item) =>
        !item.province ||
        (requiresCourierCommune(item.slug, item.province) && !item.commune),
    )
    .map((item) => item.slug);
  const isOutsideDeliveryZone = items.some(
    (item) => item.province && item.province !== "antananarivo",
  );
  const recaptchaRef = useRef<ReCAPTCHA>(null);
  const [deliveryLocationError, setDeliveryLocationError] = useState(false);
  const [deliveryTimeError, setDeliveryTimeError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState(false);
  const [showCourierLocationsRequired, setShowCourierLocationsRequired] =
    useState(false);
  const [showSourceDocumentsRequired, setShowSourceDocumentsRequired] =
    useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<{
    status: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isSubmitting && !submissionResult) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isSubmitting, submissionResult]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (deliveryStep === "contact") {
      if (missingCourierLocationSlugs.length > 0) {
        setShowCourierLocationsRequired(true);
        return;
      }
      validateCheckoutStep(2);
      validateCheckoutStep(3);
      setDeliveryStep("delivery");
      return;
    }

    setSubmitError(null);
    setSubmitted(false);
    setSubmissionResult(null);
    if (
      !delivery.startTime ||
      !delivery.endTime ||
      delivery.endTime <= delivery.startTime
    ) {
      setDeliveryTimeError(true);
      return;
    }
    setDeliveryTimeError(false);
    if (!deliveryLocation) {
      setDeliveryLocationError(true);
      return;
    }
    setDeliveryLocationError(false);
    if (missingCourierLocationSlugs.length > 0) {
      setShowCourierLocationsRequired(true);
      return;
    }
    setShowCourierLocationsRequired(false);
    const captchaToken = recaptchaRef.current?.getValue();
    if (!captchaToken) {
      setCaptchaError(true);
      return;
    }
    setCaptchaError(false);
    setIsSubmitting(true);

    try {
      const sourceFiles = await getCourierSourceFiles();
      const requestItems = items.map((item) => {
        const price = getItemTotal(item, getItemProvince(item));
        return `${item.label} (x${item.quantity})${price === null ? ` : ${item.price || t("priceToBeProvided")}` : ` : ${formatPrice(price)}`}`;
      });
      const payload = new FormData();
      payload.set("courierCart", "true");
      payload.set("nom", form.nom.trim());
      payload.set("phone", form.phone.trim());
      payload.set("whatsapp", form.whatsapp.trim());
      payload.set("email", form.email.trim());
      payload.set("paymentMethod", paymentMethod);
      payload.set("paymentReference", paymentReference.trim());
      payload.set("deliveryLatitude", String(deliveryLocation.latitude));
      payload.set("deliveryLongitude", String(deliveryLocation.longitude));
      payload.set("deliveryBuilding", delivery.building.trim());
      payload.set("deliveryLandmark", delivery.landmark.trim());
      payload.set("deliveryNickname", delivery.nickname.trim());
      payload.set("deliveryStartTime", delivery.startTime);
      payload.set("deliveryEndTime", delivery.endTime);
      payload.set("deliveryContactType", delivery.contactType);
      payload.set(
        "deliveryContactName",
        delivery.contactType === "self"
          ? form.nom.trim()
          : delivery.contactName.trim(),
      );
      payload.set(
        "deliveryContactPhone",
        delivery.contactType === "self"
          ? form.phone.trim()
          : delivery.contactPhone.trim(),
      );
      payload.set(
        "deliveryContactEmail",
        delivery.contactType === "self"
          ? form.email.trim()
          : delivery.contactEmail.trim(),
      );
      payload.set("demande", requestItems.join("\n"));
      payload.set("message", delivery.message.trim());
      payload.set("origin", "non-specifie");
      payload.set(
        "courierItemLocations",
        JSON.stringify(
          items.map((item) => ({
            slug: item.slug,
            label: item.label,
            province: item.province,
            commune: item.commune ?? null,
          })),
        ),
      );
      payload.set("captchaToken", captchaToken);
      payload.set(
        "attachmentDetails",
        JSON.stringify(
          sourceFiles.map(({ slug, name }) => ({
            itemLabel: items.find((item) => item.slug === slug)?.label ?? slug,
            filename: name,
          })),
        ),
      );
      sourceFiles.forEach(({ name, file }) =>
        payload.append("attachments", file, name),
      );

      const response = await fetch("/api/devis", {
        method: "POST",
        body: payload,
      });
      const data: unknown = await response.json();
      const serverMessage =
        typeof data === "object" &&
        data !== null &&
        "message" in data &&
        typeof data.message === "string"
          ? data.message
          : null;
      const serverError =
        typeof data === "object" &&
        data !== null &&
        "error" in data &&
        typeof data.error === "string"
          ? data.error
          : null;
      if (!response.ok) throw new Error(serverError || t("submitError"));

      await clearCart();
      setContactDetails(EMPTY_COURIER_CONTACT_DETAILS);
      recaptchaRef.current?.reset();
      setSubmitted(true);
      setSubmissionResult({
        status: "success",
        message: serverMessage || t("submitSuccess"),
      });
    } catch (error) {
      console.error("Unable to submit the courier cart request.", error);
      const message = error instanceof Error ? error.message : t("submitError");
      setSubmitError(message);
      setSubmissionResult({ status: "error", message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmissionReturn = () => {
    if (submissionResult?.status === "success") {
      const locale = pathname.split("/")[1] === "en" ? "en" : "fr";
      router.push(`/${locale}${COURIER_PAGE_PATHS.retrieval[locale]}`);
      return;
    }

    setSubmissionResult(null);
  };

  return (
    <main
      className={`mx-auto w-full max-w-7xl pt-8 pb-12 ${
        view === "cart" ? "px-4 sm:px-6 lg:px-8" : ""
      }`}
    >
      <CourierCheckoutBreadcrumbs
        activeStep={
          view === "cart" ? 0 : deliveryStep === "contact" ? 2 : 3
        }
        validatedSteps={validatedCheckoutSteps}
        onNavigateToContact={() => setDeliveryStep("contact")}
        onNavigateToDelivery={() => setDeliveryStep("delivery")}
      />
      <h1 className="mt-6 text-3xl font-black text-primary">
        {view === "registration"
          ? deliveryStep === "contact"
            ? t("registrationTitle")
            : t("deliveryTitle")
          : t("title")}
      </h1>
      {view === "cart" && (
        <p className="mt-2 text-slate-600">{t("detailsDescription")}</p>
      )}

      {items.length === 0 ? (
        <p className="mt-8 rounded-xl border border-slate-200 bg-white px-5 py-8 text-center text-slate-500">
          {submitted ? t("submitSuccess") : t("empty")}
        </p>
      ) : view === "cart" ? (
        <>
          <p className="flex gap-3 rounded-sm bg-blue-50 p-4 text-sm text-slate-500 mt-6">
            <Info className="h-5 w-5 shrink-0" />
            {globalTranslation("documentsRequired")}
          </p>
          <div className="mt-8 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="block w-full text-left text-sm text-primary xl:table xl:min-w-[1320px]">
              <thead className="hidden bg-slate-50 text-xs uppercase text-slate-500 xl:table-header-group">
                <tr>
                  <th scope="col" className="w-72 px-3 py-3 font-semibold">
                    {t("uploadSourceDocuments")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    {t("documents")}
                  </th>
                  <th scope="col" className="w-56 px-4 py-3 font-semibold">
                    {t("province")}
                  </th>
                  {hasCommuneItems && (
                    <th scope="col" className="w-56 px-4 py-3 font-semibold">
                      {t("commune")}
                    </th>
                  )}
                  <th
                    scope="col"
                    className="px-4 py-3 text-right font-semibold"
                  >
                    {t("copy")}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-right font-semibold"
                  >
                    {t("lineTotal")}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-right font-semibold"
                  >
                    {t("actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="block divide-y divide-slate-200 xl:table-row-group">
                {items.map((item) => (
                  <tr
                    key={item.slug}
                    className="mb-3 block rounded-xl border border-slate-200 bg-white p-3 last:mb-0 xl:table-row xl:rounded-none xl:border-0 xl:p-0"
                  >
                    <td className="block px-1 py-3 text-left align-top xl:table-cell xl:px-3 xl:text-left">
                      <span className="mb-1 block text-xs font-semibold uppercase text-slate-500 xl:hidden">
                        {t("uploadSourceDocuments")}
                      </span>
                      <SourceDocumentUpload
                        slug={item.slug}
                        documents={sourceDocuments[item.slug] ?? []}
                        storageError={sourceStorageError}
                        requiredMissing={
                          showSourceDocumentsRequired &&
                          !sourceDocuments[item.slug]?.length
                        }
                        onUpload={addSourceDocuments}
                        onRemove={removeSourceDocument}
                      />
                    </td>
                    <td className="block px-1 py-3 text-left align-top font-medium xl:table-cell xl:px-4 xl:text-left">
                      <span className="mb-1 block text-xs font-semibold uppercase text-slate-500 xl:hidden">
                        {t("documents")}
                      </span>
                      <CourierCartItemLabel item={item} pathname={pathname} />
                    </td>
                    <td className="block px-1 py-3 text-left align-top xl:table-cell xl:px-4">
                      <span className="mb-1 block text-xs font-semibold uppercase text-slate-500 xl:hidden">
                        {t("province")}
                      </span>
                      <label className="block text-xs font-semibold text-primary">
                        <span className="sr-only">{t("province")}</span>
                        <select
                          value={item.province ?? ""}
                          onChange={(event) =>
                            setItemProvince(
                              item.slug,
                              COURIER_PROVINCES.find(
                                (option) => option === event.target.value,
                              ) ?? null,
                            )
                          }
                          aria-label={`${item.label}: ${t("province")}`}
                          aria-required="true"
                          aria-invalid={
                            showCourierLocationsRequired && !item.province
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 font-normal outline-none transition focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                        >
                          <option value="">{t("selectProvince")}</option>
                          {COURIER_PROVINCES.map((provinceOption) => (
                            <option key={provinceOption} value={provinceOption}>
                              {t(`provinces.${provinceOption}`)}
                            </option>
                          ))}
                        </select>
                        {showCourierLocationsRequired && !item.province && (
                          <span role="alert" className="mt-1 block text-xs font-normal text-red-600">
                            {t("provinceRequired")}
                          </span>
                        )}
                      </label>
                    </td>
                    {hasCommuneItems && (
                      <td className="block px-1 py-3 text-left align-top xl:table-cell xl:px-4">
                        {requiresCourierCommune(item.slug, item.province) && (
                          <>
                            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500 xl:hidden">
                              {t("commune")}
                            </span>
                            <label className="block text-xs font-semibold text-primary">
                              <span className="sr-only">{t("commune")}</span>
                              <select
                                value={item.commune ?? ""}
                                onChange={(event) =>
                                  setItemCommune(
                                    item.slug,
                                    COURIER_COMMUNES.find(
                                      (option) => option === event.target.value,
                                    ) ?? null,
                                  )
                                }
                                aria-label={`${item.label}: ${t("commune")}`}
                                aria-required="true"
                                aria-invalid={
                                  showCourierLocationsRequired && !item.commune
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 font-normal outline-none transition focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                              >
                                <option value="">{t("selectCommune")}</option>
                                {COURIER_COMMUNES.map((commune) => (
                                  <option key={commune} value={commune}>
                                    {commune}
                                  </option>
                                ))}
                              </select>
                              {showCourierLocationsRequired &&
                                !item.commune && (
                                  <span
                                    role="alert"
                                    className="mt-1 block text-xs font-normal text-red-600"
                                  >
                                    {t("communeRequired")}
                                  </span>
                                )}
                            </label>
                          </>
                        )}
                      </td>
                    )}
                    <td className="block px-1 py-3 text-left align-top xl:table-cell xl:px-4 xl:text-right">
                      <span className="mb-1 block text-xs font-semibold uppercase text-slate-500 xl:hidden">
                        {t("copy")}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={item.pricesByQuantity ? 3 : 100}
                        value={item.quantity}
                        onChange={(event) =>
                          updateQuantity(item.slug, Number(event.target.value))
                        }
                        aria-label={`${item.label} ${t("quantity")}`}
                        className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-right"
                      />
                    </td>
                    <td className="block px-1 py-3 text-left align-top font-semibold xl:table-cell xl:px-4 xl:text-right">
                      <span className="mb-1 block text-xs font-semibold uppercase text-slate-500 xl:hidden">
                        {t("lineTotal")}
                      </span>
                      {getItemTotal(item, getItemProvince(item)) === null
                        ? item.price || t("priceToBeProvided")
                        : formatPrice(
                            getItemTotal(item, getItemProvince(item))!,
                          )}
                    </td>
                    <td className="block px-1 py-3 text-left align-top xl:table-cell xl:px-4 xl:text-right">
                      <span className="mb-1 block text-xs font-semibold uppercase text-slate-500 xl:hidden">
                        {t("actions")}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.slug)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                        aria-label={`${t("remove")} ${item.label}`}
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>{t("remove")}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="block bg-slate-50 xl:table-footer-group">
                <tr className="flex items-center justify-between border-t border-slate-200 xl:table-row xl:border-0">
                  <th
                    scope="row"
                    colSpan={hasCommuneItems ? 5 : 4}
                    className="block px-4 py-4 text-left font-bold xl:table-cell"
                  >
                    {t("total")}
                  </th>
                  <td className="block px-4 py-4 text-right font-bold xl:table-cell">
                    {formatPrice(total)}
                  </td>
                  <td className="hidden xl:table-cell" />
                </tr>
                {hasUnpricedItems && (
                  <tr className="block xl:table-row">
                    <td
                      colSpan={hasCommuneItems ? 7 : 6}
                      className="block px-4 pb-4 text-right text-xs text-slate-500 xl:table-cell"
                    >
                      {t("excludingUnpricedItems")}
                    </td>
                  </tr>
                )}
              </tfoot>
            </table>
          </div>
          {showSourceDocumentsRequired &&
            missingSourceDocumentSlugs.length > 0 && (
              <p role="alert" className="mt-4 text-sm text-red-600">
                {t("sourceDocumentsRequired")}
              </p>
            )}
          {showCourierLocationsRequired &&
            missingCourierLocationSlugs.length > 0 && (
              <p role="alert" className="mt-2 text-sm text-red-600">
                {t("courierLocationsRequired")}
              </p>
            )}
            <div className="mt-8 flex flex-wrap items-center justify-end gap-3">
              <Link
            href="/panier-coursier/paiement"
            onClick={(event) => {
              if (
                !isHydrated ||
                missingSourceDocumentSlugs.length > 0 ||
                missingCourierLocationSlugs.length > 0
              ) {
                event.preventDefault();
                setShowSourceDocumentsRequired(true);
                setShowCourierLocationsRequired(true);
              } else {
                validateCheckoutStep(0);
              }
            }}
            className="mt-8 inline-flex items-center justify-end rounded-full bg-secondary px-8 py-3 text-sm font-semibold text-white transition hover:bg-secondary/90"
          >
            {t("continueToPayment")} &nbsp;
            <MoveRight />
          </Link>
            </div>
          
        </>
      ) : !paymentMethod || !paymentReference.trim() ? (
        <div className="mt-8 rounded-xl border border-amber-300 bg-amber-50 p-5">
          <p role="alert" className="text-sm text-amber-900">
            {t("paymentDetailsRequired")}
          </p>
          <Link
            href="/panier-coursier/paiement"
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-primary/90"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("backToPayment")}
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-primary">
            <p className="font-semibold">{t("total")}: {formatPrice(total)}</p>
            {hasUnpricedItems && (
              <p className="mt-1 text-slate-500">
                {t("excludingUnpricedItems")}
              </p>
            )}
          </div>
          <form
            onSubmit={handleSubmit}
            aria-busy={isSubmitting}
            className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"
          >
            <h2 className="text-xl font-bold text-primary">
              {deliveryStep === "contact"
                ? t("requestDetails")
                : t("deliveryTitle")}
            </h2>
            {deliveryStep === "contact" ? (
              <>
                {showCourierLocationsRequired &&
                  missingCourierLocationSlugs.length > 0 && (
                    <p role="alert" className="text-sm text-red-600">
                      {t("courierLocationsRequired")}{" "}
                      <Link
                        href="/panier-coursier"
                        className="inline-flex items-center gap-1 font-semibold underline"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        {t("returnToCart")}
                      </Link>
                    </p>
                  )}
                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      ["nom", "fullName", "text", "name"],
                      ["phone", "phone", "tel", "tel"],
                      ["whatsapp", "whatsapp", "tel", "tel"],
                      ["email", "email", "email", "email"],
                    ] as const
                  ).map(([field, labelKey, type, autoComplete]) => (
                    <label
                      key={field}
                      className="block text-sm font-medium text-primary"
                    >
                      {t(labelKey)}
                      <input
                        type={type}
                        name={field}
                        value={form[field]}
                        onChange={(event) => {
                          invalidateCheckoutStepsFrom(2);
                          setForm((current) => ({
                            ...current,
                            [field]: event.target.value,
                          }));
                        }}
                        autoComplete={autoComplete}
                        required
                        className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                      />
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <Link
                    href="/panier-coursier/paiement"
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-300 px-6 py-3 text-sm font-semibold text-primary transition hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    {t("previousStep")}
                  </Link>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-white transition hover:bg-secondary/90"
                  >
                    {t("nextStep")} &nbsp;
                    <ArrowRight />
                  </button>
                </div>
              </>
            ) : (
              <div className="w-full max-w-3xl space-y-6">
                <p className="text-sm leading-6 text-slate-600">
                  {t("deliveryDescription")}
                </p>
                <div className="space-y-3">
                  <label className="block text-sm font-medium text-primary">
                    {t("deliveryLocation")}
                  </label>
                  <CourierDeliveryMap
                    province={items[0]?.province ?? "antananarivo"}
                    value={deliveryLocation}
                    onSelect={(location) => {
                      setDeliveryLocation(location);
                      setDeliveryLocationError(false);
                    }}
                  />
                  {deliveryLocationError && (
                    <p role="alert" className="text-sm text-red-600">
                      {t("deliveryLocationRequired")}
                    </p>
                  )}
                </div>
                <section
                  aria-labelledby="delivery-details-title"
                  className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5"
                >
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3
                        id="delivery-details-title"
                        className="text-sm font-semibold text-primary"
                      >
                        {t("deliveryDetailsTitle")}
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-slate-600">
                        {t("deliveryDetailsDescription")}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
                      {quoteT("form.optional")}
                    </span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    {(
                      [
                        ["building", "deliveryBuilding", 120],
                        ["landmark", "deliveryLandmark", 200],
                        ["nickname", "deliveryNickname", 80],
                      ] as const
                    ).map(([field, labelKey, maxLength]) => (
                      <label
                        key={field}
                        className="block space-y-1.5 text-sm font-medium text-primary"
                      >
                        <span>{t(labelKey)}</span>
                        <input
                          type="text"
                          value={delivery[field]}
                          maxLength={maxLength}
                          onChange={(event) =>
                            setDelivery((current) => ({
                              ...current,
                              [field]: event.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                        />
                      </label>
                    ))}
                  </div>
                </section>
                <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4 sm:p-5">
                  <legend className="text-sm font-medium text-primary">
                    {t("deliveryTime")}
                  </legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-medium text-primary">
                      {t("deliveryFrom")}
                      <input
                        type="time"
                        value={delivery.startTime}
                        onChange={(event) => {
                          setDelivery((current) => ({
                            ...current,
                            startTime: event.target.value,
                          }));
                          setDeliveryTimeError(false);
                        }}
                        required
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                      />
                    </label>
                    <label className="block text-sm font-medium text-primary">
                      {t("deliveryUntil")}
                      <input
                        type="time"
                        value={delivery.endTime}
                        min={delivery.startTime || undefined}
                        onChange={(event) => {
                          setDelivery((current) => ({
                            ...current,
                            endTime: event.target.value,
                          }));
                          setDeliveryTimeError(false);
                        }}
                        required
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                      />
                    </label>
                  </div>
                  {deliveryTimeError && (
                    <p role="alert" className="text-sm text-red-600">
                      {t("deliveryTimeRangeInvalid")}
                    </p>
                  )}
                </fieldset>
                <fieldset className="space-y-4 rounded-2xl border border-slate-200 p-4 sm:p-5">
                  <legend className="text-sm font-semibold text-primary">
                    {t("deliveryContact")}
                  </legend>
                  <div className="flex flex-wrap gap-3 text-sm">
                    {(["self", "other"] as const).map((contactType) => (
                      <label
                        key={contactType}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-primary transition hover:border-secondary/50"
                      >
                        <input
                          type="radio"
                          name="deliveryContactType"
                          value={contactType}
                          checked={delivery.contactType === contactType}
                          onChange={() =>
                            setDelivery((current) => ({
                              ...current,
                              contactType,
                            }))
                          }
                          className="accent-secondary"
                        />
                        {t(
                          contactType === "self"
                            ? "contactMe"
                            : "contactOther",
                        )}
                      </label>
                    ))}
                  </div>
                  {delivery.contactType === "self" ? (
                    <p className="text-sm text-slate-600">
                      {t("deliveryContactUsesClientInfo")}
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-3">
                      {(
                        [
                          ["contactName", "fullName", "text", "name"],
                          ["contactPhone", "phone", "tel", "tel"],
                          ["contactEmail", "email", "email", "email"],
                        ] as const
                      ).map(([field, labelKey, type, autoComplete]) => (
                        <label
                          key={field}
                          className="block text-sm font-medium text-primary"
                        >
                          {t(labelKey)}
                          <input
                            type={type}
                            value={delivery[field]}
                            onChange={(event) =>
                              setDelivery((current) => ({
                                ...current,
                                [field]: event.target.value,
                              }))
                            }
                            autoComplete={autoComplete}
                            required
                            className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>
                <p className="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm leading-6 text-slate-600">
                  {t("deliveryNote")}
                </p>
                <label className="block text-sm font-medium text-primary">
                  <span className="mb-2 flex items-center gap-2">
                    <MessageSquareText className="h-4 w-4 text-secondary" />
                    {quoteT("form.message")}
                    <span className="font-normal text-slate-500">
                      ({quoteT("form.optional")})
                    </span>
                  </span>
                  <textarea
                    name="message"
                    value={delivery.message}
                    onChange={(event) =>
                      setDelivery((current) => ({
                        ...current,
                        message: event.target.value,
                      }))
                    }
                    rows={4}
                    maxLength={2000}
                    placeholder={quoteT("form.messagePlaceholder")}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                  />
                </label>
                <div className="max-w-full overflow-hidden">
                  <div className="origin-top-left scale-[0.84] min-[375px]:scale-100">
                    <ReCAPTCHA
                      ref={recaptchaRef}
                      sitekey={process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY!}
                      onChange={() => setCaptchaError(false)}
                    />
                  </div>
                </div>
                {captchaError && (
                  <p role="alert" className="text-sm text-red-600">
                    {t("captchaRequired")}
                  </p>
                )}
              </div>
            )}
            {submitError && (
              <p role="alert" className="max-w-3xl text-sm text-red-600">
                {submitError}
              </p>
            )}
            {submitted && (
              <p role="status" className="max-w-3xl text-sm text-green-700">
                {t("submitSuccess")}
              </p>
            )}
            {deliveryStep === "delivery" && (
              <div className="flex w-full max-w-3xl flex-col gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setDeliveryStep("contact")}
                  className="inline-flex w-full items-center justify-center rounded-full border border-slate-300 px-6 py-3 text-sm font-semibold text-primary transition hover:bg-slate-50 sm:w-auto"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  {t("previousStep")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || items.length === 0}
                  className="inline-flex w-full items-center justify-center rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-white transition hover:bg-secondary/90 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {isSubmitting ? t("submitting") : t("submit")}
                  {!isSubmitting && <ArrowRight className="ml-2 h-4 w-4" />}
                </button>
              </div>
            )}
          </form>
        </>
      )}
      {(isSubmitting || submissionResult) &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="courier-submit-title"
              aria-describedby={
                submissionResult ? "courier-submit-message" : undefined
              }
              className="w-full max-w-md rounded-3xl bg-white px-6 py-8 text-center shadow-2xl sm:p-10"
            >
              {isSubmitting ? (
                <>
                  <Image
                    src="/giff/axcel_livreur_route_fumee_fleche.gif"
                    alt=""
                    width={448}
                    height={448}
                    unoptimized
                    loading="eager"
                    className="mx-auto h-36 w-36 rounded-2xl object-cover"
                  />
                  <h2
                    id="courier-submit-title"
                    tabIndex={-1}
                    autoFocus
                    className="mt-5 text-lg font-bold text-primary"
                  >
                    {t("submissionInProgress")}
                  </h2>
                </>
              ) : (
                <>
                  <h2
                    id="courier-submit-title"
                    className={`text-xl font-bold ${
                      submissionResult?.status === "success"
                        ? "text-green-700"
                        : "text-red-700"
                    }`}
                  >
                    {t(
                      submissionResult?.status === "success"
                        ? "submissionSucceeded"
                        : "submissionFailed",
                    )}
                  </h2>
                  <p
                    id="courier-submit-message"
                    role={
                      submissionResult?.status === "success"
                        ? "status"
                        : "alert"
                    }
                    className="mt-3 text-sm text-slate-600"
                  >
                    {submissionResult?.message}
                  </p>
                  <button
                    type="button"
                    autoFocus
                    onClick={handleSubmissionReturn}
                    className="mt-6 inline-flex items-center justify-center rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-white transition hover:bg-secondary/90"
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    {t(
                      submissionResult?.status === "success"
                        ? "continueSelection"
                        : "returnToCart",
                    )}
                  </button>
                </>
              )}
            </section>
          </div>,
          document.body,
        )}
    </main>
  );
}

export function CourierPaymentDetails() {
  const {
    items,
    sourceDocuments,
    paymentMethod,
    setPaymentMethod,
    paymentReference,
    setPaymentReference,
    validatedCheckoutSteps,
    validateCheckoutStep,
    invalidateCheckoutStepsFrom,
    setDeliveryStep,
  } = useCourierCart();
  const t = useTranslations("CourierCart");
  const globalTranslation = useTranslations("Global");
  const [showPaymentDetailsError, setShowPaymentDetailsError] = useState(false);
  const hasMissingSourceDocuments = items.some(
    (item) => !sourceDocuments[item.slug]?.length,
  );
  const hasMissingCourierLocations = items.some(
    (item) =>
      !item.province ||
      (requiresCourierCommune(item.slug, item.province) && !item.commune),
  );
  const total = items.reduce(
    (sum, item) => sum + (getItemTotal(item, getItemProvince(item)) ?? 0),
    0,
  );
  const hasUnpricedItems = items.some(
    (item) => getItemTotal(item, getItemProvince(item)) === null,
  );

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pt-8 pb-12 sm:px-6 lg:px-8">
      <CourierCheckoutBreadcrumbs
        activeStep={1}
        validatedSteps={validatedCheckoutSteps}
        onNavigateToContact={() => setDeliveryStep("contact")}
        onNavigateToDelivery={() => setDeliveryStep("delivery")}
      />
      <h1 className="mt-6 text-3xl font-black text-primary">
        {t("paymentTitle")}
      </h1>
      {items.length === 0 ? (
        <>
          <p className="mt-8 rounded-xl border border-slate-200 bg-white px-5 py-8 text-center text-slate-500">
            {t("empty")}
          </p>
          <Link
            href="/panier-coursier"
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-full border border-slate-300 px-6 py-3 text-sm font-semibold text-primary transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("returnToCart")}
          </Link>
        </>
      ) : hasMissingSourceDocuments || hasMissingCourierLocations ? (
        <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-5">
          <p role="alert" className="text-sm text-red-700">
            {hasMissingSourceDocuments
              ? t("sourceDocumentsRequired")
              : t("courierLocationsRequired")}
          </p>
          <Link
            href="/panier-coursier"
            className="mt-4 inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-primary/90"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("returnToCart")}
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-4 text-lg text-slate-500">
            {globalTranslation("paymentMethodsInfo")}
          </p>
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-primary">
            <p className="font-semibold">
              {t("total")}: {formatPrice(total)}
            </p>
            {hasUnpricedItems && (
              <p className="mt-1 text-slate-500">
                {t("excludingUnpricedItems")}
              </p>
            )}
          </div>
          <Image
            src="/images/payment/payment.jpeg"
            alt={t("paymentImageAlt")}
            width={1600}
            height={1094}
            sizes="(max-width: 640px) calc(100vw - 2rem), 672px"
            className="mt-6 h-auto w-full max-w-2xl rounded-xl object-contain"
          />
          <div className="mt-6 space-y-5 rounded-xl border border-slate-200 bg-white p-5">
            <fieldset
              aria-invalid={showPaymentDetailsError && !paymentMethod}
              className="space-y-3"
            >
              <legend className="text-sm font-semibold text-primary">
                {t("paymentMethod")}
              </legend>
              <div className="flex flex-wrap gap-4">
                {(
                  [
                    { value: "mvola", label: t("mvola") },
                    { value: "orange-money", label: t("orangeMoney") },
                  ] as const
                ).map((option) => (
                  <label
                    key={option.value}
                    className="inline-flex items-center gap-2 text-sm text-primary"
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={option.value}
                      checked={paymentMethod === option.value}
                      onChange={() => {
                        invalidateCheckoutStepsFrom(1);
                        setPaymentMethod(option.value);
                        setPaymentReference("");
                        setShowPaymentDetailsError(false);
                      }}
                      required
                      className="accent-secondary"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block text-sm font-medium text-primary">
              {t("paymentReference")}
              <input
                type="text"
                name="paymentReference"
                value={paymentReference}
                onChange={(event) => {
                  invalidateCheckoutStepsFrom(1);
                  setPaymentReference(event.target.value);
                  setShowPaymentDetailsError(false);
                }}
                autoComplete="off"
                required
                aria-invalid={
                  showPaymentDetailsError && !paymentReference.trim()
                }
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-secondary focus:ring-2 focus:ring-secondary/20"
              />
            </label>
            {showPaymentDetailsError &&
              (!paymentMethod || !paymentReference.trim()) && (
                <p role="alert" className="text-sm text-red-600">
                  {t("paymentDetailsRequired")}
                </p>
              )}
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-end gap-3">
            <Link
              href="/panier-coursier"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-300 px-6 py-3 text-sm font-semibold text-primary transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              {t("returnToCart")}
            </Link>
            <Link
              href="/panier-coursier/coordonnees"
              onClick={(event) => {
                if (!paymentMethod || !paymentReference.trim()) {
                  event.preventDefault();
                  setShowPaymentDetailsError(true);
                  return;
                }
                validateCheckoutStep(1);
              }}
              className="inline-flex items-center justify-center rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-white transition hover:bg-secondary/90"
            >
              {t("continueToRegistration")} &nbsp;
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </>
      )}
    </main>
  );
}

function SourceDocumentUpload({
  slug,
  documents,
  storageError,
  requiredMissing,
  onUpload,
  onRemove,
}: {
  slug: string;
  documents: CourierSourceDocument[];
  storageError: boolean;
  requiredMissing: boolean;
  onUpload: (slug: string, files: File[]) => Promise<void>;
  onRemove: (slug: string, id: string) => Promise<void>;
}) {
  const t = useTranslations("CourierCart");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraMountedRef = useRef(true);
  const [error, setError] = useState<
    "invalidFiles" | "totalSizeExceeded" | "uploadFailed" | "viewFailed" | null
  >(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    name: string;
    url: string;
    resourceUrl?: string;
  } | null>(null);

  const stopCamera = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setIsCameraOpen(false);
    setCameraError(null);
  }, []);

  useEffect(() => {
    cameraMountedRef.current = true;
    return () => {
      cameraMountedRef.current = false;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isCameraOpen || !videoRef.current || !cameraStreamRef.current) return;
    const video = videoRef.current;
    video.srcObject = cameraStreamRef.current;
    return () => {
      video.srcObject = null;
    };
  }, [isCameraOpen]);

  useEffect(() => {
    if (!isCameraOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") stopCamera();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isCameraOpen, stopCamera]);

  useEffect(() => {
    if (!preview) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      URL.revokeObjectURL(preview.url);
      if (preview.resourceUrl) URL.revokeObjectURL(preview.resourceUrl);
    };
  }, [preview]);

  const processFiles = async (files: File[]) => {
    setError(null);
    if (files.length === 0) return;

    const validFiles = files.filter((file) => {
      const extension = file.name.split(".").pop()?.toLowerCase();
      const supportedExtension = ["jpg", "jpeg", "png", "pdf"].includes(
        extension ?? "",
      );
      const supportedType = !file.type || SOURCE_ALLOWED_TYPES.has(file.type);
      return (
        supportedExtension && supportedType && file.size <= SOURCE_MAX_FILE_SIZE
      );
    });

    try {
      if (validFiles.length > 0) await onUpload(slug, validFiles);
      if (validFiles.length !== files.length) setError("invalidFiles");
    } catch (uploadError) {
      if (uploadError instanceof SourceDocumentLimitError) {
        setError("totalSizeExceeded");
        return;
      }
      console.error(
        `Unable to save source documents for courier item "${slug}".`,
        uploadError,
      );
      setError("uploadFailed");
    }
  };

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    void processFiles(files);
  };

  const openCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t("cameraUnavailable"));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      if (!cameraMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStreamRef.current = stream;
      setIsCameraOpen(true);
    } catch (cameraAccessError) {
      console.error(
        `Unable to access the camera for courier item "${slug}".`,
        cameraAccessError,
      );
      setCameraError(t("cameraAccessError"));
    }
  };

  const capturePhoto = () => {
    setCameraError(null);
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError(t("cameraNotReady"));
      return;
    }

    const scale = Math.min(
      1,
      1920 / Math.max(video.videoWidth, video.videoHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      setCameraError(t("cameraCaptureError"));
      return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError(t("cameraCaptureError"));
          return;
        }
        const file = new File([blob], `courier-document-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        stopCamera();
        void processFiles([file]);
      },
      "image/jpeg",
      0.9,
    );
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void processFiles(Array.from(event.dataTransfer.files));
  };

  const handleRemove = async (id: string) => {
    setError(null);
    try {
      await onRemove(slug, id);
    } catch (removeError) {
      console.error(
        `Unable to remove a source document for courier item "${slug}".`,
        removeError,
      );
      setError("uploadFailed");
    }
  };

  const handleView = async (id: string) => {
    setError(null);
    try {
      const document = await getSourceDocument(id);
      if (!document) throw new Error("Source document was not found");
      const isImage = /\.(jpg|jpeg|png)$/i.test(document.name);
      const resourceUrl = isImage
        ? URL.createObjectURL(document.file)
        : undefined;
      const url = resourceUrl
        ? URL.createObjectURL(
            new Blob(
              [
                `<html><head><style>html,body{width:100%;height:100%;margin:0}body{display:flex;align-items:center;justify-content:center;background:#fff}img{max-width:100%;max-height:100%;object-fit:contain}</style></head><body><img src="${resourceUrl}" alt=""></body></html>`,
              ],
              { type: "text/html" },
            ),
          )
        : URL.createObjectURL(document.file);
      setPreview({
        name: document.name,
        url,
        resourceUrl,
      });
    } catch (viewError) {
      console.error(
        `Unable to display a source document for courier item "${slug}".`,
        viewError,
      );
      setError("viewFailed");
    }
  };

  return (
    <div className="w-72 max-w-full space-y-2">
      {requiredMissing && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {t("sourceDocumentRequired")}
        </p>
      )}
      <div
        onDragEnter={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setIsDragging(false);
          }
        }}
        onDrop={handleDrop}
        className={`rounded-lg border border-dashed p-2 text-center transition-colors focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 ${
          isDragging
            ? "border-primary bg-primary/10"
            : requiredMissing
              ? "border-red-300 bg-red-50"
              : "border-slate-200 bg-slate-50/70 hover:border-primary/50 hover:bg-primary/[0.03]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
          onChange={handleUpload}
          className="sr-only"
          tabIndex={-1}
          aria-label={t("sourceDocuments")}
        />
        <p className="text-[11px] font-medium text-primary">
          {t("dropFilesHere")}
        </p>
        <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
          {t("sourceDocumentsHelp")}
        </p>
        <div className="mt-2 flex gap-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-md bg-primary px-2 py-1.5 text-[10px] font-semibold text-white shadow-sm transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
          >
            <CloudUpload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t("browseFiles")}</span>
          </button>
          <button
            type="button"
            onClick={() => void openCamera()}
            className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-md border border-primary px-2 py-1.5 text-[10px] font-semibold text-primary transition hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
          >
            <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t("takePhoto")}</span>
          </button>
        </div>
      </div>
      {storageError && (
        <p role="status" className="text-[11px] text-red-600">
          {t("storageUnavailable")}
        </p>
      )}
      {error && (
        <p role="status" className="text-[11px] text-red-600">
          {t(error)}
        </p>
      )}
      {cameraError && !isCameraOpen && (
        <p role="alert" className="text-[11px] text-red-600">
          {cameraError}
        </p>
      )}
      {documents.length > 0 && (
        <ul className="space-y-1">
          {documents.map((document) => (
            <li
              key={document.id}
              className="flex items-center justify-between gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-1"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate text-[10px] font-medium text-primary">
                  {document.name}
                </span>
              </span>
              <span className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => void handleView(document.id)}
                  className="rounded p-1 text-primary transition hover:bg-primary/10"
                  aria-label={`${t("view")} ${document.name}`}
                  title={t("view")}
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleRemove(document.id)}
                  className="rounded p-1 text-red-600 transition hover:bg-red-50"
                  aria-label={`${t("remove")} ${document.name}`}
                  title={t("remove")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {isCameraOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="courier-camera-title"
              className="w-full max-w-xl rounded-2xl bg-white p-4 shadow-2xl sm:p-6"
            >
              <div className="mb-4 flex items-center justify-between gap-4">
                <h2
                  id="courier-camera-title"
                  className="text-lg font-bold text-primary"
                >
                  {t("cameraTitle")}
                </h2>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-primary"
                  aria-label={t("cancelCamera")}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                aria-label={t("cameraPreview")}
                className="max-h-[65vh] w-full rounded-lg bg-black object-contain"
              />
              {cameraError && (
                <p role="alert" className="mt-3 text-sm text-red-600">
                  {cameraError}
                </p>
              )}
              <div className="mt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {t("cancelCamera")}
                </button>
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="inline-flex items-center gap-2 rounded-full bg-secondary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-secondary/90"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  {t("capturePhoto")}
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}
      {preview &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="courier-document-preview-title"
              className="w-full max-w-4xl rounded-xl bg-white p-4 shadow-xl"
            >
              <div className="mb-3 flex items-center justify-between gap-4">
                <h2
                  id="courier-document-preview-title"
                  className="min-w-0 truncate text-sm font-semibold text-primary"
                >
                  {preview.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100"
                  aria-label={t("closePreview")}
                >
                  <X className="h-4 w-4" />
                  {t("closePreview")}
                </button>
              </div>
              <iframe
                src={preview.url}
                title={preview.name}
                className="h-[75vh] w-full rounded-md border border-slate-200"
              />
            </section>
          </div>,
          document.body,
        )}
    </div>
  );
}

export default function CourierCartProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [items, setItems] = useState<CourierCartItem[]>([]);
  const [contactDetails, setContactDetails] =
    useState<CourierContactDetails>(EMPTY_COURIER_CONTACT_DETAILS);
  const [paymentMethod, setPaymentMethod] =
    useState<CourierPaymentMethod>("");
  const [paymentReference, setPaymentReference] = useState("");
  const [validatedCheckoutSteps, setValidatedCheckoutSteps] = useState<
    CourierCheckoutStep[]
  >([]);
  const [deliveryStep, setDeliveryStep] = useState<CourierDeliveryStep>(
    "contact",
  );
  const [deliveryLocation, setDeliveryLocation] =
    useState<CourierDeliveryLocation | null>(null);
  const [delivery, setDelivery] = useState<CourierDeliveryDetails>(
    EMPTY_COURIER_DELIVERY_DETAILS,
  );
  const validateCheckoutStep = useCallback((step: CourierCheckoutStep) => {
    setValidatedCheckoutSteps((current) =>
      current.includes(step) ? current : [...current, step],
    );
  }, []);
  const invalidateCheckoutStepsFrom = useCallback(
    (step: CourierCheckoutStep) => {
      setValidatedCheckoutSteps((current) =>
        current.filter((validatedStep) => validatedStep < step),
      );
      if (step <= 2) setDeliveryStep("contact");
      if (step === 0) {
        setPaymentMethod("");
        setPaymentReference("");
        setDeliveryLocation(null);
        setDelivery(EMPTY_COURIER_DELIVERY_DETAILS);
      }
    },
    [],
  );
  const [sourceDocuments, setSourceDocuments] = useState<
    Record<string, CourierSourceDocument[]>
  >({});
  const [sourceStorageError, setSourceStorageError] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const openCart = useCallback(() => setIsCartOpen(true), []);
  const closeCart = useCallback(() => setIsCartOpen(false), []);
  const toggleCart = useCallback(
    () => setIsCartOpen((isOpen) => !isOpen),
    [],
  );

  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      try {
        const documents = await getAllSourceDocuments();
        if (active) {
          setSourceDocuments(
            documents.reduce<Record<string, CourierSourceDocument[]>>(
              (grouped, document) => {
                (grouped[document.slug] ??= []).push({
                  id: document.id,
                  name: document.name,
                  size: document.size,
                });
                return grouped;
              },
              {},
            ),
          );
        }
      } catch (error) {
        console.error("Unable to load courier source documents.", error);
        if (active) setSourceStorageError(true);
      }

      try {
        const savedCart = window.localStorage.getItem(CART_STORAGE_KEY);
        if (savedCart) {
          const parsed: unknown = JSON.parse(savedCart);
          if (!Array.isArray(parsed) || !parsed.every(isCartItem)) {
            throw new Error("Saved courier cart has an invalid format");
          }
          if (active) {
            setItems(parsed);
          }
        }
      } catch (error) {
        console.error(
          "Unable to load the courier cart from local storage.",
          error,
        );
        try {
          window.localStorage.removeItem(CART_STORAGE_KEY);
        } catch (cleanupError) {
          console.error(
            "Unable to clear the invalid courier cart from local storage.",
            cleanupError,
          );
        }
      }

      try {
        const savedCheckout = window.localStorage.getItem(CHECKOUT_STORAGE_KEY);
        if (savedCheckout) {
          const parsed: unknown = JSON.parse(savedCheckout);
          if (!isCourierCheckoutState(parsed)) {
            throw new Error("Saved courier checkout has an invalid format");
          }
          if (active) {
            setContactDetails(parsed.contactDetails);
            setPaymentMethod(parsed.paymentMethod);
            setPaymentReference(parsed.paymentReference);
            setValidatedCheckoutSteps(parsed.validatedCheckoutSteps);
            setDeliveryStep(parsed.deliveryStep);
            setDeliveryLocation(parsed.deliveryLocation);
            setDelivery({
              ...parsed.delivery,
              building: parsed.delivery.building ?? "",
              landmark: parsed.delivery.landmark ?? "",
              nickname: parsed.delivery.nickname ?? "",
            });
          }
        }
      } catch (error) {
        console.error(
          "Unable to load courier checkout details from local storage.",
          error,
        );
        try {
          window.localStorage.removeItem(CHECKOUT_STORAGE_KEY);
        } catch (cleanupError) {
          console.error(
            "Unable to clear invalid courier checkout details from local storage.",
            cleanupError,
          );
        }
      }

      if (active) {
        setIsHydrated(true);
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (error) {
      console.error("Unable to save the courier cart to local storage.", error);
    }
  }, [items, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      if (items.length === 0) {
        window.localStorage.removeItem(CHECKOUT_STORAGE_KEY);
        return;
      }

      const checkoutState: StoredCourierCheckoutState = {
        contactDetails,
        paymentMethod,
        paymentReference,
        validatedCheckoutSteps,
        deliveryStep,
        deliveryLocation,
        delivery,
      };
      window.localStorage.setItem(
        CHECKOUT_STORAGE_KEY,
        JSON.stringify(checkoutState),
      );
    } catch (error) {
      console.error(
        "Unable to save courier checkout details to local storage.",
        error,
      );
    }
  }, [
    contactDetails,
    delivery,
    deliveryLocation,
    deliveryStep,
    isHydrated,
    items,
    paymentMethod,
    paymentReference,
    validatedCheckoutSteps,
  ]);

  const setItemProvince = useCallback(
    (slug: string, province: CourierProvince | null) => {
      if (province !== null && !COURIER_PROVINCES.includes(province)) return;
      invalidateCheckoutStepsFrom(0);
      setItems((currentItems) =>
        currentItems.map((item) =>
          item.slug === slug
            ? {
                ...item,
                province,
                commune: province === "antananarivo" ? item.commune : null,
              }
            : item,
        ),
      );
    },
    [invalidateCheckoutStepsFrom],
  );

  const setItemCommune = useCallback(
    (slug: string, commune: CourierCommune | null) => {
      if (commune !== null && !COURIER_COMMUNES.includes(commune)) return;
      invalidateCheckoutStepsFrom(0);
      setItems((currentItems) =>
        currentItems.map((item) =>
          item.slug === slug ? { ...item, commune } : item,
        ),
      );
    },
    [invalidateCheckoutStepsFrom],
  );

  const addItem = useCallback(
    (item: CourierCartItem) => {
      invalidateCheckoutStepsFrom(0);
      setItems((currentItems) => {
        const existingItem = currentItems.find(
          (current) => current.slug === item.slug,
        );
        if (!existingItem) {
          return [...currentItems, { ...item, province: null, commune: null }];
        }

        return currentItems.map((current) =>
          current.slug === item.slug
            ? {
                ...item,
                province: current.province ?? item.province ?? null,
                commune: current.commune ?? item.commune ?? null,
              }
            : current,
        );
      });
    },
    [invalidateCheckoutStepsFrom],
  );

  const removeItem = useCallback(
    (slug: string) => {
      invalidateCheckoutStepsFrom(0);
      setItems((currentItems) =>
        currentItems.filter((item) => item.slug !== slug),
      );
      setSourceDocuments((currentDocuments) => {
        const nextDocuments = { ...currentDocuments };
        delete nextDocuments[slug];
        return nextDocuments;
      });
      void deleteItemSourceDocuments(slug).catch((error: unknown) => {
        console.error(
          `Unable to delete source documents for courier item "${slug}".`,
          error,
        );
        setSourceStorageError(true);
      });
    },
    [invalidateCheckoutStepsFrom],
  );

  const updateQuantity = useCallback(
    (slug: string, value: number) => {
      invalidateCheckoutStepsFrom(0);
      const quantity = Math.min(
        100,
        Math.max(1, Number.isFinite(value) ? Math.round(value) : 1),
      );
      setItems((currentItems) =>
        currentItems.map((item) => {
          if (item.slug !== slug) return item;
          return {
            ...item,
            quantity: item.pricesByQuantity ? Math.min(3, quantity) : quantity,
          };
        }),
      );
    },
    [invalidateCheckoutStepsFrom],
  );

  const addSourceDocuments = useCallback(
    async (slug: string, files: File[]) => {
      try {
        const savedDocuments = await saveSourceDocuments(slug, files);
        invalidateCheckoutStepsFrom(0);
        setSourceDocuments((currentDocuments) => ({
          ...currentDocuments,
          [slug]: [...(currentDocuments[slug] ?? []), ...savedDocuments],
        }));
        setSourceStorageError(false);
      } catch (error) {
        if (error instanceof SourceDocumentLimitError) throw error;
        setSourceStorageError(true);
        throw error;
      }
    },
    [invalidateCheckoutStepsFrom],
  );

  const removeSourceDocument = useCallback(
    async (slug: string, id: string) => {
      try {
        await deleteSourceDocument(id);
        invalidateCheckoutStepsFrom(0);
        setSourceDocuments((currentDocuments) => ({
          ...currentDocuments,
          [slug]: (currentDocuments[slug] ?? []).filter(
            (document) => document.id !== id,
          ),
        }));
        setSourceStorageError(false);
      } catch (error) {
        setSourceStorageError(true);
        throw error;
      }
    },
    [invalidateCheckoutStepsFrom],
  );

  const clearCart = useCallback(async () => {
    setItems([]);
    setSourceDocuments({});
    setPaymentMethod("");
    setPaymentReference("");
    setValidatedCheckoutSteps([]);
    setDeliveryStep("contact");
    setDeliveryLocation(null);
    setDelivery(EMPTY_COURIER_DELIVERY_DETAILS);
    try {
      await clearSourceDocuments();
      setSourceStorageError(false);
    } catch (error) {
      console.error("Unable to clear sent courier source documents.", error);
      setSourceStorageError(true);
    }
  }, []);

  const cart = useMemo(
    () => ({
      items,
      contactDetails,
      setContactDetails,
      paymentMethod,
      setPaymentMethod,
      paymentReference,
      setPaymentReference,
      validatedCheckoutSteps,
      validateCheckoutStep,
      invalidateCheckoutStepsFrom,
      deliveryStep,
      setDeliveryStep,
      deliveryLocation,
      setDeliveryLocation,
      delivery,
      setDelivery,
      isCartOpen,
      openCart,
      closeCart,
      toggleCart,
      isHydrated,
      setItemProvince,
      setItemCommune,
      sourceDocuments,
      sourceStorageError,
      addItem,
      removeItem,
      updateQuantity,
      addSourceDocuments,
      removeSourceDocument,
      clearCart,
    }),
    [
      items,
      contactDetails,
      paymentMethod,
      paymentReference,
      validatedCheckoutSteps,
      validateCheckoutStep,
      invalidateCheckoutStepsFrom,
      deliveryStep,
      deliveryLocation,
      delivery,
      isCartOpen,
      openCart,
      closeCart,
      toggleCart,
      isHydrated,
      setItemProvince,
      setItemCommune,
      sourceDocuments,
      sourceStorageError,
      addItem,
      removeItem,
      updateQuantity,
      addSourceDocuments,
      removeSourceDocument,
      clearCart,
    ],
  );

  return (
    <CourierCartContext.Provider value={cart}>
      {children}
      <CourierCartButton />
    </CourierCartContext.Provider>
  );
}
