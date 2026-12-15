"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Info, MessageSquareText, MoveRight, Trash2 } from "lucide-react";
import ReCAPTCHA from "react-google-recaptcha";
import { Link } from "@/i18n/navigation";
import { COURIER_COMMUNES, COURIER_PROVINCES, requiresCourierCommune } from "./courier-pricing";
import { COURIER_PAGE_PATHS, formatPrice, getItemProvince, getItemTotal } from "./courier-cart-utils";
import { getCourierSourceFiles } from "./courier-source-storage";
import { useCourierCart } from "./courier-cart-context";
import { CourierCheckoutBreadcrumbs } from "./courier-checkout-breadcrumbs";
import { CourierCartItemLabel } from "./courier-cart-item-label";
import { CourierDeliveryMap } from "./courier-delivery-map";
import { SourceDocumentUpload } from "./courier-source-document-upload";
import { EMPTY_COURIER_CONTACT_DETAILS } from "./courier-cart-types";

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
