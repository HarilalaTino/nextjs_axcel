"use client";

import { createPortal } from "react-dom";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";

export function CourierSubmissionDialog({
  isSubmitting,
  submissionResult,
  onReturn,
}: {
  isSubmitting: boolean;
  submissionResult: { status: "success" | "error"; message: string } | null;
  onReturn: () => void;
}) {
  const t = useTranslations("CourierCart");
  if (!isSubmitting && !submissionResult) return null;
  return createPortal(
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
              className={`text-xl font-bold ${submissionResult?.status === "success" ? "text-green-700" : "text-red-700"}`}
            >
              {t(
                submissionResult?.status === "success"
                  ? "submissionSucceeded"
                  : "submissionFailed",
              )}
            </h2>
            <p
              id="courier-submit-message"
              role={submissionResult?.status === "success" ? "status" : "alert"}
              className="mt-3 text-sm text-slate-600"
            >
              {submissionResult?.message}
            </p>
            <button
              type="button"
              autoFocus
              onClick={onReturn}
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
  );
}
