"use client";

import { FileText, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { useCourierCart } from "./courier-cart-context";
import { formatPrice, getItemProvince, getItemTotal } from "./courier-cart-utils";
import { CourierCartItemLabel } from "./courier-cart-item-label";

export function CourierCartButton() {
  const {
    items,
    removeItem,
    updateQuantity,
    isCartOpen,
    closeCart,
    toggleCart,
  } = useCourierCart();
  const t = useTranslations("CourierCart");
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const courierPageSuffixes = [
    "/recuperation-diplome-releves",
    "/diploma-and-transcript-collection",
    "/recuperation-traduction-document",
    "/recovery-translation-retrieval",
    "/toutes-autres-recuperations-et-certifications",
    "/all-other-recoveries-and-certifications",
  ];

  if (!courierPageSuffixes.some((suffix) => pathname.endsWith(suffix)))
    return null;

  const total = items.reduce(
    (sum, item) => sum + (getItemTotal(item, getItemProvince(item)) ?? 0),
    0,
  );
  const hasUnpricedItems = items.some(
    (item) => getItemTotal(item, getItemProvince(item)) === null,
  );
  const handleRemove = (slug: string) => {
    removeItem(slug);
    const selectedSlugs = (searchParams.get("type") ?? "")
      .split(",")
      .filter((value) => value && value !== slug);
    const nextParams = new URLSearchParams(searchParams.toString());
    if (selectedSlugs.length > 0) {
      nextParams.set("type", selectedSlugs.join(","));
    } else {
      nextParams.delete("type");
    }
    router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });
  };

  return (
    <div className="fixed bottom-5 left-1/2 right-auto z-50 -translate-x-1/2 sm:left-auto sm:right-18 sm:translate-x-0">
      {isCartOpen && (
        <section
          aria-label={t("title")}
          className="mb-3 w-[min(24rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between bg-primary px-4 py-3 text-white">
            <h2 className="font-semibold">{t("title")}</h2>
            <button
              type="button"
              onClick={closeCart}
              className="rounded p-1 hover:bg-white/10"
              aria-label={t("close")}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500">{t("empty")}</p>
          ) : (
            <>
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto px-4">
                {items.map((item) => (
                  <li key={item.slug} className="flex items-start gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-primary">
                        <CourierCartItemLabel item={item} pathname={pathname} />
                      </p>

                      <label className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        {t("quantity")}
                        <input
                          type="number"
                          min={1}
                          max={item.pricesByQuantity ? 3 : 100}
                          value={item.quantity}
                          onChange={(event) =>
                            updateQuantity(
                              item.slug,
                              Number(event.target.value),
                            )
                          }
                          className="w-16 rounded border border-slate-200 px-2 py-1 text-center text-primary"
                        />
                      </label>
                      <p className="mt-1 text-xs font-medium text-slate-600">
                        {getItemTotal(item, getItemProvince(item)) === null
                          ? item.price || t("priceToBeProvided")
                          : formatPrice(
                              getItemTotal(item, getItemProvince(item))!,
                            )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(item.slug)}
                      className="rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      aria-label={`${t("remove")} ${item.label}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex justify-between gap-3 text-sm font-bold text-primary">
                  <span>{t("total")}</span>
                  <span>{formatPrice(total)}</span>
                </div>
                {hasUnpricedItems && (
                  <p className="mt-1 text-right text-xs text-slate-500">
                    {t("excludingUnpricedItems")}
                  </p>
                )}
              </div>
            </>
          )}
          <div className="border-t border-slate-200 px-4 py-3">
            <Link
              href="/panier-coursier"
              className="block rounded-lg bg-primary px-3 py-2 text-center text-sm font-semibold text-white transition hover:bg-primary/90"
            >
              {t("viewCart")}
            </Link>
          </div>
        </section>
      )}
      <button
        type="button"
        onClick={toggleCart}
        className="ml-auto flex items-center gap-2 rounded-full bg-secondary px-4 py-3 font-semibold text-white shadow-lg transition hover:bg-secondary/90"
        aria-expanded={isCartOpen}
        aria-label={`${t("title")} (${items.length})`}
      >
        <FileText className="h-5 w-5" />
        <span>{t("title")}</span>
        <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-1 text-xs font-bold text-secondary">
          {items.length}
        </span>
      </button>
    </div>
  );
}
