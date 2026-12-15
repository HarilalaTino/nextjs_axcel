"use client";

import { useTranslations } from "next-intl";
import { MoveRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { CourierCheckoutStep } from "./courier-cart-types";

export function CourierCheckoutBreadcrumbs({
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
