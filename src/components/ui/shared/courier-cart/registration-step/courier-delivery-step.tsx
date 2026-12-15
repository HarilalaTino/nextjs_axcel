"use client";

import type { RefObject } from "react";
import { useTranslations } from "next-intl";
import { MessageSquareText } from "lucide-react";
import ReCAPTCHA from "react-google-recaptcha";
import { useCourierCart } from "../../courier-cart-context";
import { CourierDeliveryMap } from "../../courier-delivery-map";

type CourierDeliveryStepProps = {
  deliveryLocationError: boolean;
  setDeliveryLocationError: (value: boolean) => void;
  deliveryTimeError: boolean;
  setDeliveryTimeError: (value: boolean) => void;
  captchaError: boolean;
  setCaptchaError: (value: boolean) => void;
  recaptchaRef: RefObject<ReCAPTCHA | null>;
};

export function CourierDeliveryStep({
  deliveryLocationError,
  setDeliveryLocationError,
  deliveryTimeError,
  setDeliveryTimeError,
  captchaError,
  setCaptchaError,
  recaptchaRef,
}: CourierDeliveryStepProps) {
  const {
    items,
    deliveryLocation,
    setDeliveryLocation,
    delivery,
    setDelivery,
  } = useCourierCart();
  const t = useTranslations("CourierCart");
  const quoteT = useTranslations("QuotePage");

  return (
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
                  setDelivery((current) => ({ ...current, contactType }))
                }
                className="accent-secondary"
              />
              {t(contactType === "self" ? "contactMe" : "contactOther")}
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
  );
}
