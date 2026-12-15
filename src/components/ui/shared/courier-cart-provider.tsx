"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { COURIER_COMMUNES, COURIER_PROVINCES, type CourierCommune, type CourierProvince } from "./courier-pricing";
import type { CourierCartItem, CourierContactDetails, CourierPaymentMethod, CourierCheckoutStep, CourierDeliveryStep, CourierDeliveryDetails, CourierDeliveryLocation, StoredCourierCheckoutState, CourierSourceDocument } from "./courier-cart-types";
import { EMPTY_COURIER_CONTACT_DETAILS, EMPTY_COURIER_DELIVERY_DETAILS } from "./courier-cart-types";
import {
  clearSourceDocuments,
  deleteItemSourceDocuments,
  deleteSourceDocument,
  getAllSourceDocuments,
  saveSourceDocuments,
  SourceDocumentLimitError,
} from "./courier-source-storage";
import {
  CART_STORAGE_KEY,
  CHECKOUT_STORAGE_KEY,
  isCartItem,
  isCourierCheckoutState,
  normalizeCourierCheckoutState,
} from "./courier-cart-utils";
import { CourierCartButton } from "./courier-cart-button";
import { CourierCartContext } from "./courier-cart-context";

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
          const parsed = normalizeCourierCheckoutState(
            JSON.parse(savedCheckout),
          );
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

