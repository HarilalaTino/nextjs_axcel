"use client";

import { useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useCourierCart } from "../../courier-cart-context";

export function CourierContactStep({
  missingCourierLocationSlugs,
  showCourierLocationsRequired,
}: {
  missingCourierLocationSlugs: string[];
  showCourierLocationsRequired: boolean;
}) {
  const { contactDetails, setContactDetails, invalidateCheckoutStepsFrom } =
    useCourierCart();
  const t = useTranslations("CourierCart");
  return (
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
            ["fullName", "fullName", "text", "name", "nom"],
            ["phone", "phone", "tel", "tel", "phone"],
            ["whatsapp", "whatsapp", "tel", "tel", "whatsapp"],
            ["email", "email", "email", "email", "email"],
          ] as const
        ).map(([field, labelKey, type, autoComplete, formName]) => (
          <label key={field} className="block text-sm font-medium text-primary">
            {t(labelKey)}
            <input
              type={type}
              name={formName}
              value={contactDetails[field]}
              onChange={(event) => {
                invalidateCheckoutStepsFrom(2);
                setContactDetails((current) => ({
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
          {t("nextStep")} <ArrowRight />
        </button>
      </div>
    </>
  );
}
