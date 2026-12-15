"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { Info, MoveRight, Trash2 } from "lucide-react";
import { Link } from "@/i18n/navigation";
import {
  COURIER_COMMUNES,
  COURIER_PROVINCES,
  requiresCourierCommune,
} from "../../courier-pricing";
import {
  formatPrice,
  getItemProvince,
  getItemTotal,
} from "../../courier-cart-utils";
import { useCourierCart } from "../../courier-cart-context";
import { CourierCartItemLabel } from "../../courier-cart-item-label";
import { SourceDocumentUpload } from "../../courier-source-document-upload";

export function CourierCartStep() {
  const {
    items,
    sourceDocuments,
    sourceStorageError,
    addSourceDocuments,
    removeSourceDocument,
    setItemProvince,
    setItemCommune,
    removeItem,
    updateQuantity,
    validateCheckoutStep,
    isHydrated,
  } = useCourierCart();
  const t = useTranslations("CourierCart");
  const globalTranslation = useTranslations("Global");
  const pathname = usePathname();
  const [showCourierLocationsRequired, setShowCourierLocationsRequired] =
    useState(false);
  const [showSourceDocumentsRequired, setShowSourceDocumentsRequired] =
    useState(false);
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

  return (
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
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                {t("copy")}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                {t("lineTotal")}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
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
                      <span
                        role="alert"
                        className="mt-1 block text-xs font-normal text-red-600"
                      >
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
                          {showCourierLocationsRequired && !item.commune && (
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
                    : formatPrice(getItemTotal(item, getItemProvince(item))!)}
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
      {showSourceDocumentsRequired && missingSourceDocumentSlugs.length > 0 && (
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
  );
}
