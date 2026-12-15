"use client";

import { useTranslations } from "next-intl";
import { useCourierCart } from "./courier-cart-context";
import { CourierCheckoutBreadcrumbs } from "./courier-checkout-breadcrumbs";
import { CourierCartStep } from "./courier-cart/cart-step/courier-cart-step";
import { CourierRegistrationStep } from "./courier-cart/registration-step/courier-registration-step";

export function CourierCartDetails({
  view = "cart",
}: {
  view?: "cart" | "registration";
}) {
  const {
    items,
    validatedCheckoutSteps,
    setDeliveryStep,
  } = useCourierCart();
  const t = useTranslations("CourierCart");

  if (view === "registration") {
    return <CourierRegistrationStep />;
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pt-8 pb-12 sm:px-6 lg:px-8">
      <CourierCheckoutBreadcrumbs
        activeStep={0}
        validatedSteps={validatedCheckoutSteps}
        onNavigateToContact={() => setDeliveryStep("contact")}
        onNavigateToDelivery={() => setDeliveryStep("delivery")}
      />
      <h1 className="mt-6 text-3xl font-black text-primary">{t("title")}</h1>
      <p className="mt-2 text-slate-600">{t("detailsDescription")}</p>
      {items.length === 0 ? (
        <p className="mt-8 rounded-xl border border-slate-200 bg-white px-5 py-8 text-center text-slate-500">
          {t("empty")}
        </p>
      ) : (
        <CourierCartStep />
      )}
    </main>
  );
}
