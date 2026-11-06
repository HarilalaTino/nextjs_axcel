'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ShoppingCart, Trash2, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';

const CART_STORAGE_KEY = 'axcel-courier-cart';

export type CourierCartItem = {
  slug: string;
  label: string;
  quantity: number;
  quantityAware: boolean;
  unitPriceAr?: number;
  pricesByQuantity?: Record<number, number>;
  price?: string;
};

type CourierCartContextValue = {
  items: CourierCartItem[];
  addItem: (item: CourierCartItem) => void;
  removeItem: (slug: string) => void;
  updateQuantity: (slug: string, quantity: number) => void;
};

const CourierCartContext = createContext<CourierCartContextValue | null>(null);

const isCartItem = (value: unknown): value is CourierCartItem => {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Partial<CourierCartItem>;
  return typeof item.slug === 'string'
    && typeof item.label === 'string'
    && typeof item.quantity === 'number'
    && item.quantity >= 1
    && typeof item.quantityAware === 'boolean'
    && (item.unitPriceAr === undefined || typeof item.unitPriceAr === 'number')
    && (item.price === undefined || typeof item.price === 'string')
    && (item.pricesByQuantity === undefined
      || (typeof item.pricesByQuantity === 'object'
        && item.pricesByQuantity !== null
        && Object.values(item.pricesByQuantity).every((price) => typeof price === 'number')));
};

export function useCourierCart() {
  const cart = useContext(CourierCartContext);
  if (!cart) throw new Error('useCourierCart must be used within a CourierCartProvider');
  return cart;
}

function getItemTotal(item: CourierCartItem): number | null {
  if (item.pricesByQuantity) return item.pricesByQuantity[item.quantity] ?? null;
  return item.unitPriceAr === undefined ? null : item.unitPriceAr * item.quantity;
}

function formatPrice(price: number): string {
  return `${price.toLocaleString('fr-FR')} Ar`;
}

function CourierCartButton() {
  const { items, removeItem, updateQuantity } = useCourierCart();
  const t = useTranslations('CourierCart');
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isOpen, setIsOpen] = useState(false);
  const courierPageSuffixes = [
    '/recuperation-diplome-releves',
    '/diploma-and-transcript-collection',
    '/recuperation-traduction-document',
    '/recovery-translation-retrieval',
    '/toutes-autres-recuperations-et-certifications',
    '/all-other-recoveries-and-certifications',
  ];

  if (!courierPageSuffixes.some((suffix) => pathname.endsWith(suffix))) return null;

  const total = items.reduce((sum, item) => sum + (getItemTotal(item) ?? 0), 0);
  const hasUnpricedItems = items.some((item) => getItemTotal(item) === null);
  const handleRemove = (slug: string) => {
    removeItem(slug);
    const selectedSlugs = (searchParams.get('type') ?? '').split(',').filter((value) => value && value !== slug);
    const nextParams = new URLSearchParams(searchParams.toString());
    if (selectedSlugs.length > 0) {
      nextParams.set('type', selectedSlugs.join(','));
    } else {
      nextParams.delete('type');
    }
    router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {isOpen && (
        <section
          aria-label={t('title')}
          className="mb-3 w-[min(24rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between bg-primary px-4 py-3 text-white">
            <h2 className="font-semibold">{t('title')}</h2>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded p-1 hover:bg-white/10"
              aria-label={t('close')}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500">{t('empty')}</p>
          ) : (
            <>
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto px-4">
                {items.map((item) => (
                  <li key={item.slug} className="flex items-start gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-primary">{item.label}</p>
                      <label className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        {t('quantity')}
                        <input
                          type="number"
                          min={1}
                          max={item.pricesByQuantity ? 3 : 100}
                          value={item.quantity}
                          onChange={(event) => updateQuantity(item.slug, Number(event.target.value))}
                          className="w-16 rounded border border-slate-200 px-2 py-1 text-center text-primary"
                        />
                      </label>
                      <p className="mt-1 text-xs font-medium text-slate-600">
                        {getItemTotal(item) === null
                          ? item.price || t('priceToBeProvided')
                          : formatPrice(getItemTotal(item)!)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(item.slug)}
                      className="rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      aria-label={`${t('remove')} ${item.label}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex justify-between gap-3 text-sm font-bold text-primary">
                  <span>{t('total')}</span>
                  <span>{formatPrice(total)}</span>
                </div>
                {hasUnpricedItems && (
                  <p className="mt-1 text-right text-xs text-slate-500">{t('excludingUnpricedItems')}</p>
                )}
              </div>
            </>
          )}
          <div className="border-t border-slate-200 px-4 py-3">
            <Link
              href="/panier-coursier"
              className="block rounded-lg bg-secondary px-3 py-2 text-center text-sm font-semibold text-white transition hover:bg-secondary/90"
            >
              {t('viewCart')}
            </Link>
          </div>
        </section>
      )}
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="ml-auto flex items-center gap-2 rounded-full bg-secondary px-4 py-3 font-semibold text-white shadow-lg transition hover:bg-secondary/90"
        aria-expanded={isOpen}
        aria-label={`${t('title')} (${items.length})`}
      >
        <ShoppingCart className="h-5 w-5" />
        <span>{t('title')}</span>
        <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-1 text-xs font-bold text-secondary">
          {items.length}
        </span>
      </button>
    </div>
  );
}

export function CourierCartDetails() {
  const { items, removeItem, updateQuantity } = useCourierCart();
  const t = useTranslations('CourierCart');
  const total = items.reduce((sum, item) => sum + (getItemTotal(item) ?? 0), 0);
  const hasUnpricedItems = items.some((item) => getItemTotal(item) === null);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <Link
        href="/service-coursier"
        className="inline-flex items-center gap-2 text-sm font-semibold text-secondary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        {t('continueSelection')}
      </Link>
      <h1 className="mt-6 text-3xl font-black text-primary">{t('title')}</h1>
      <p className="mt-2 text-slate-600">{t('detailsDescription')}</p>

      {items.length === 0 ? (
        <p className="mt-8 rounded-xl border border-slate-200 bg-white px-5 py-8 text-center text-slate-500">
          {t('empty')}
        </p>
      ) : (
        <>
          <div className="mt-8 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[640px] text-left text-sm text-primary">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">{t('item')}</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">{t('quantity')}</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">{t('lineTotal')}</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((item) => (
                  <tr key={item.slug}>
                    <td className="px-4 py-3 font-medium">{item.label}</td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number"
                        min={1}
                        max={item.pricesByQuantity ? 3 : 100}
                        value={item.quantity}
                        onChange={(event) => updateQuantity(item.slug, Number(event.target.value))}
                        aria-label={`${item.label} ${t('quantity')}`}
                        className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right"
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {getItemTotal(item) === null
                        ? item.price || t('priceToBeProvided')
                        : formatPrice(getItemTotal(item)!)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeItem(item.slug)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                        aria-label={`${t('remove')} ${item.label}`}
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>{t('remove')}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50">
                <tr>
                  <th scope="row" colSpan={2} className="px-4 py-4 text-left font-bold">{t('total')}</th>
                  <td className="px-4 py-4 text-right font-bold">{formatPrice(total)}</td>
                  <td />
                </tr>
                {hasUnpricedItems && (
                  <tr>
                    <td colSpan={4} className="px-4 pb-4 text-right text-xs text-slate-500">
                      {t('excludingUnpricedItems')}
                    </td>
                  </tr>
                )}
              </tfoot>
            </table>
          </div>
        </>
      )}
    </main>
  );
}

export default function CourierCartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CourierCartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    try {
      const savedCart = window.localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        const parsed: unknown = JSON.parse(savedCart);
        if (!Array.isArray(parsed) || !parsed.every(isCartItem)) {
          throw new Error('Saved courier cart has an invalid format');
        }
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setItems(parsed);
      }
    } catch (error) {
      console.error('Unable to load the courier cart from local storage.', error);
      try {
        window.localStorage.removeItem(CART_STORAGE_KEY);
      } catch (cleanupError) {
        console.error('Unable to clear the invalid courier cart from local storage.', cleanupError);
      }
    }
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (error) {
      console.error('Unable to save the courier cart to local storage.', error);
    }
  }, [items, isHydrated]);

  const addItem = useCallback((item: CourierCartItem) => {
    setItems((currentItems) => {
      const existing = currentItems.some((current) => current.slug === item.slug);
      return existing
        ? currentItems.map((current) => current.slug === item.slug ? item : current)
        : [...currentItems, item];
    });
  }, []);

  const removeItem = useCallback((slug: string) => {
    setItems((currentItems) => currentItems.filter((item) => item.slug !== slug));
  }, []);

  const updateQuantity = useCallback((slug: string, value: number) => {
    const quantity = Math.min(100, Math.max(1, Number.isFinite(value) ? Math.round(value) : 1));
    setItems((currentItems) => currentItems.map((item) => {
      if (item.slug !== slug) return item;
      return {
        ...item,
        quantity: item.pricesByQuantity ? Math.min(3, quantity) : quantity,
      };
    }));
  }, []);

  const cart = useMemo(() => ({ items, addItem, removeItem, updateQuantity }), [items, addItem, removeItem, updateQuantity]);

  return (
    <CourierCartContext.Provider value={cart}>
      {children}
      <CourierCartButton />
    </CourierCartContext.Provider>
  );
}
