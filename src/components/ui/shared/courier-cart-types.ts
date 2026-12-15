import type { Dispatch, SetStateAction } from "react";
import type { CourierCommune, CourierProvince } from "./courier-pricing";

export type CourierSourceDocument = {
  id: string;
  name: string;
  size: number;
};

export type CourierDeliveryLocation = {
  latitude: number;
  longitude: number;
};

export type CourierPlaceSearchResult = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
};

export type CourierDeliveryDetails = {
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

export type StoredCourierDeliveryDetails = Omit<
  CourierDeliveryDetails,
  "building" | "landmark" | "nickname"
> &
  Partial<Pick<CourierDeliveryDetails, "building" | "landmark" | "nickname">>;

export const EMPTY_COURIER_DELIVERY_DETAILS: CourierDeliveryDetails = {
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

export type CourierCartItem = {
  slug: string;
  label: string;
  href?: string;
  quantity: number;
  quantityAware: boolean;
  unitPriceAr?: number;
  additionalUnitPriceAr?: number;
  fixedFeeAr?: number;
  unitPricesByProvince?: Partial<Record<CourierProvince, number>>;
  pricesByQuantity?: Record<number, number>;
  price?: string;
  province?: CourierProvince | null;
  commune?: CourierCommune | null;
};

export type CourierContactDetails = {
  fullName: string;
  phone: string;
  whatsapp: string;
  email: string;
};

export type CourierPaymentMethod = "" | "mvola" | "orange-money";
export type CourierCheckoutStep = 0 | 1 | 2 | 3;
export type CourierDeliveryStep = "contact" | "delivery";

export const EMPTY_COURIER_CONTACT_DETAILS: CourierContactDetails = {
  fullName: "",
  phone: "",
  whatsapp: "",
  email: "",
};

export type StoredCourierCheckoutState = {
  contactDetails: CourierContactDetails;
  paymentMethod: CourierPaymentMethod;
  paymentReference: string;
  validatedCheckoutSteps: CourierCheckoutStep[];
  deliveryStep: CourierDeliveryStep;
  deliveryLocation: CourierDeliveryLocation | null;
  delivery: StoredCourierDeliveryDetails;
};

export type CourierCartContextValue = {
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
