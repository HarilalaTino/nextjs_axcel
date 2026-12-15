'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { useCourierCart } from './courier-cart';
import type { CourierProvince } from './courier-pricing';

type CourierDiplomaOption = {
  slug: string;
  label: string;
  price?: string;
  quantityAware?: boolean;
  unitPriceAr?: number;
  additionalUnitPriceAr?: number;
  fixedFeeAr?: number;
  unitPricesByProvince?: Partial<Record<CourierProvince, number>>;
  pricesByQuantity?: Record<number, number>;
};

type CourierDiplomaSelectionProps = {
  options: CourierDiplomaOption[];
  requiredMessage?: string;
  quantityLabel?: string;
};

const getSelectedSlugs = (value: string | null) =>
  (value ?? '')
    .split(',')
    .map((slug) => slug.trim())
    .filter(Boolean);

const getOptionPrice = (option: CourierDiplomaOption, quantity: number, province: CourierProvince) => {
  if (option.pricesByQuantity) {
    const price = option.pricesByQuantity[quantity];
    return price ? `${price.toLocaleString('fr-FR')} Ar` : null;
  }

  const unitPrice = option.unitPricesByProvince?.[province] ?? option.unitPriceAr;
  if (unitPrice) {
    const additionalUnitPrice = option.additionalUnitPriceAr ?? unitPrice;
    const totalPrice =
      (option.fixedFeeAr ?? 0) +
      unitPrice +
      additionalUnitPrice * (quantity - 1);
    const additionalPriceLabel = option.additionalUnitPriceAr
      ? ` (${additionalUnitPrice.toLocaleString('fr-FR')} Ar par exemplaire)`
      : '';
    return `${totalPrice.toLocaleString('fr-FR')} Ar${additionalPriceLabel}`;
  }

  return null;
};

export default function CourierDiplomaSelection({
  options,
  requiredMessage,
  quantityLabel = 'Quantité',
}: CourierDiplomaSelectionProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
    items: cartItems,
    isHydrated,
    addItem,
    removeItem,
    openCart,
    updateQuantity: updateCartQuantity,
  } = useCourierCart();
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!isHydrated) return;
    const urlSlugs = getSelectedSlugs(searchParams.get('type'));
    const optionSlugs = new Set(options.map((option) => option.slug));
    const cartSlugs = cartItems
      .filter((item) => optionSlugs.has(item.slug))
      .map((item) => item.slug);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedSlugs([...new Set([...urlSlugs, ...cartSlugs])]);
    // Cart updates are handled by selection handlers; restore only on hydration or navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated, options, pathname, searchParams]);

  const updateUrl = (slugs: string[]) => {
    const nextParams = new URLSearchParams(searchParams.toString());

    if (slugs.length > 0) {
      nextParams.set('type', slugs.join(','));
    } else {
      nextParams.delete('type');
    }

    router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });
  };

  const toggleOption = (slug: string) => {
    const isSelected = selectedSlugs.includes(slug);
    const nextSlugs = isSelected
      ? selectedSlugs.filter((selectedSlug) => selectedSlug !== slug)
      : [...selectedSlugs, slug];

    setSelectedSlugs(nextSlugs);
    setQuantities((previous) => ({
      ...previous,
      [slug]: isSelected ? previous[slug] ?? 1 : 1,
    }));
    if (isSelected) {
      removeItem(slug);
    } else {
      const option = options.find((item) => item.slug === slug);
      if (option) {
        const quantity = cartItems.find((item) => item.slug === slug)?.quantity
          ?? quantities[slug]
          ?? 1;
        addItem({
          slug,
          label: option.label,
          href: pathname,
          quantity,
          quantityAware: Boolean(option.quantityAware),
          unitPriceAr: option.unitPriceAr,
          additionalUnitPriceAr: option.additionalUnitPriceAr,
          fixedFeeAr: option.fixedFeeAr,
          unitPricesByProvince: option.unitPricesByProvince,
          pricesByQuantity: option.pricesByQuantity,
          price: option.price,
        });
        openCart();
      }
    }
    updateUrl(nextSlugs);
  };

  const updateQuantity = (slug: string, value: number) => {
    const quantity = Math.max(1, Number.isFinite(value) ? Math.round(value) : 1);
    setQuantities((previous) => ({ ...previous, [slug]: quantity }));
    if (selectedSlugs.includes(slug)) updateCartQuantity(slug, quantity);
  };

  return (
    <>
      <ul className="mt-4 space-y-3" aria-label="Options de documents">
        {options.map((option) => {
          const selected = selectedSlugs.includes(option.slug);
          const cartItem = cartItems.find((item) => item.slug === option.slug);
          const quantity = selected
            ? cartItem?.quantity ?? quantities[option.slug] ?? 1
            : quantities[option.slug] ?? 1;
          const province = cartItem?.province ?? 'antananarivo';
          const price = getOptionPrice(option, quantity, province);
          const displayLabel = option.price && !price ? `${option.label} : ${option.price}` : option.label;

          return (
            <li key={option.slug} className="flex items-start gap-3.5">
              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3.5">
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggleOption(option.slug)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${selected
                    ? 'border-secondary bg-secondary text-white'
                    : 'border-slate-300 bg-white text-transparent'
                    }`}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1 text-slate-600">
                  <span className="block">{displayLabel} {price ? `: ${price} ` : ''}</span>
                </span>
              </label>
              {selected && (
                <input
                  type="number"
                  min={1}
                  max={option.pricesByQuantity ? 3 : 100}
                  value={quantity}
                  onChange={(event) => updateQuantity(option.slug, Number(event.target.value))}
                  aria-label={`${option.label} ${quantityLabel}`}
                  className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-sm text-primary"
                />
              )}
            </li>
          );
        })}
      </ul>
      {requiredMessage && selectedSlugs.length === 0 && (
        <p
          className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
          role="status"
        >
          {requiredMessage}
        </p>
      )}
    </>
  );
}

export function CourierCartViewLink() {
  const { items, isHydrated } = useCourierCart();
  const t = useTranslations('CourierCart');

  if (!isHydrated || items.length === 0) return null;

  return (
    <Link
      href="/panier-coursier"
      className="rounded-md bg-secondary px-5 py-2.5 text-center text-sm font-medium text-white transition-colors hover:bg-secondary/90 sm:w-auto"
    >
      {t('viewCart')}
    </Link>
  );
}
