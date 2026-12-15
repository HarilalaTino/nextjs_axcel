"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import ReCAPTCHA from "react-google-recaptcha";
import { Link } from "@/i18n/navigation";
import { requiresCourierCommune } from "../../courier-pricing";
import {
  COURIER_PAGE_PATHS,
  formatPrice,
  getItemProvince,
  getItemTotal,
} from "../../courier-cart-utils";
import { getCourierSourceFiles } from "../../courier-source-storage";
import { useCourierCart } from "../../courier-cart-context";
import { CourierCheckoutBreadcrumbs } from "../../courier-checkout-breadcrumbs";
import { EMPTY_COURIER_CONTACT_DETAILS } from "../../courier-cart-types";
import { CourierContactStep } from "./courier-contact-step";
import { CourierDeliveryStep } from "./courier-delivery-step";
import { CourierSubmissionDialog } from "./courier-submission-dialog";
import { TopCenterNotification } from "../../top-center-notification";

export function CourierRegistrationStep() {
  const {
    items,
    contactDetails,
    setContactDetails,
    paymentMethod,
    paymentReference,
    validatedCheckoutSteps,
    validateCheckoutStep,
    deliveryStep,
    setDeliveryStep,
    deliveryLocation,
    delivery,
    clearCart,
  } = useCourierCart();
  const t = useTranslations("CourierCart");
  const pathname = usePathname();
  const router = useRouter();
  const recaptchaRef = useRef<ReCAPTCHA>(null);
  const [deliveryLocationError, setDeliveryLocationError] = useState(false);
  const [deliveryTimeError, setDeliveryTimeError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState(false);
  const [showCourierLocationsRequired, setShowCourierLocationsRequired] =
    useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [notification, setNotification] = useState<{
    status: "success" | "error";
    title: string;
    message: string;
  } | null>(null);
  const [submissionResult, setSubmissionResult] = useState<{
    status: "success" | "error";
    message: string;
  } | null>(null);
  const closeNotification = useCallback(() => setNotification(null), []);
  const total = items.reduce(
    (sum, item) => sum + (getItemTotal(item, getItemProvince(item)) ?? 0),
    0,
  );
  const hasUnpricedItems = items.some(
    (item) => getItemTotal(item, getItemProvince(item)) === null,
  );
  const missingCourierLocationSlugs = items
    .filter(
      (item) =>
        !item.province ||
        (requiresCourierCommune(item.slug, item.province) && !item.commune),
    )
    .map((item) => item.slug);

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
    setNotification(null);
    if (
      !delivery.startTime ||
      !delivery.endTime ||
      delivery.endTime <= delivery.startTime
    ) {
      setDeliveryTimeError(true);
      setNotification({
        status: "error",
        title: t("submissionFailed"),
        message: t("deliveryTimeRangeInvalid"),
      });
      return;
    }
    setDeliveryTimeError(false);
    if (!deliveryLocation) {
      setDeliveryLocationError(true);
      setNotification({
        status: "error",
        title: t("submissionFailed"),
        message: t("deliveryLocationRequired"),
      });
      return;
    }
    setDeliveryLocationError(false);
    if (missingCourierLocationSlugs.length > 0) {
      setShowCourierLocationsRequired(true);
      setNotification({
        status: "error",
        title: t("submissionFailed"),
        message: t("courierLocationsRequired"),
      });
      return;
    }
    setShowCourierLocationsRequired(false);
    const captchaToken = recaptchaRef.current?.getValue();
    if (!captchaToken) {
      setCaptchaError(true);
      setNotification({
        status: "error",
        title: t("submissionFailed"),
        message: t("captchaRequired"),
      });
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
      payload.set("nom", contactDetails.fullName.trim());
      payload.set("phone", contactDetails.phone.trim());
      payload.set("whatsapp", contactDetails.whatsapp.trim());
      payload.set("email", contactDetails.email.trim());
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
          ? contactDetails.fullName.trim()
          : delivery.contactName.trim(),
      );
      payload.set(
        "deliveryContactPhone",
        delivery.contactType === "self"
          ? contactDetails.phone.trim()
          : delivery.contactPhone.trim(),
      );
      payload.set(
        "deliveryContactEmail",
        delivery.contactType === "self"
          ? contactDetails.email.trim()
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
      setNotification({
        status: "success",
        title: t("submissionSucceeded"),
        message: serverMessage || t("submitSuccess"),
      });
      setSubmissionResult({
        status: "success",
        message: serverMessage || t("submitSuccess"),
      });
    } catch (error) {
      console.error("Unable to submit the courier cart request.", error);
      const message = error instanceof Error ? error.message : t("submitError");
      setSubmitError(message);
      setNotification({
        status: "error",
        title: t("submissionFailed"),
        message,
      });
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

  if (items.length === 0) {
    return (
      <>
        {notification && (
          <TopCenterNotification
            {...notification}
            onClose={closeNotification}
          />
        )}
        <CourierSubmissionDialog
          isSubmitting={isSubmitting}
          submissionResult={submissionResult}
          onReturn={handleSubmissionReturn}
        />
        <main className="mx-auto w-full max-w-7xl pt-8 pb-12">
          <p className="mt-8 rounded-xl border border-slate-200 bg-white px-5 py-8 text-center text-slate-500">
            {submitted ? t("submitSuccess") : t("empty")}
          </p>
        </main>
      </>
    );
  }
  if (!paymentMethod || !paymentReference.trim()) {
    return (
      <main className="mx-auto w-full max-w-7xl pt-8 pb-12">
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
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl pt-8 pb-12">
      <CourierCheckoutBreadcrumbs
        activeStep={deliveryStep === "contact" ? 2 : 3}
        validatedSteps={validatedCheckoutSteps}
        onNavigateToContact={() => setDeliveryStep("contact")}
        onNavigateToDelivery={() => setDeliveryStep("delivery")}
      />
      <h1 className="mt-6 text-3xl font-black text-primary">
        {deliveryStep === "contact"
          ? t("registrationTitle")
          : t("deliveryTitle")}
      </h1>
      <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-primary">
        <p className="font-semibold">
          {t("total")}: {formatPrice(total)}
        </p>
        {hasUnpricedItems && (
          <p className="mt-1 text-slate-500">{t("excludingUnpricedItems")}</p>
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
          <CourierContactStep
            missingCourierLocationSlugs={missingCourierLocationSlugs}
            showCourierLocationsRequired={showCourierLocationsRequired}
          />
        ) : (
          <CourierDeliveryStep
            deliveryLocationError={deliveryLocationError}
            setDeliveryLocationError={setDeliveryLocationError}
            deliveryTimeError={deliveryTimeError}
            setDeliveryTimeError={setDeliveryTimeError}
            captchaError={captchaError}
            setCaptchaError={setCaptchaError}
            recaptchaRef={recaptchaRef}
          />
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
      {notification && (
        <TopCenterNotification
          {...notification}
          onClose={closeNotification}
        />
      )}
      <CourierSubmissionDialog
        isSubmitting={isSubmitting}
        submissionResult={submissionResult}
        onReturn={handleSubmissionReturn}
      />
    </main>
  );
}
