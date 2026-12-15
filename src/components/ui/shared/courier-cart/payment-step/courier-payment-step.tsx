"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { requiresCourierCommune } from "../../courier-pricing";
import { useCourierCart } from "../../courier-cart-context";
import {
  formatPrice,
  getItemProvince,
  getItemTotal,
} from "../../courier-cart-utils";
import { CourierCheckoutBreadcrumbs } from "../../courier-checkout-breadcrumbs";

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
