"use client";

import NextLink from "next/link";
import type { CourierCartItem } from "./courier-cart-types";
import { getCourierItemHref } from "./courier-cart-utils";

export function CourierCartItemLabel({ item, pathname }: { item: CourierCartItem; pathname: string }) {
  const href = item.href ?? getCourierItemHref(item.slug, pathname);
  if (!href) return item.label;
  return <NextLink href={href} className="transition hover:text-secondary hover:underline">{item.label}</NextLink>;
}
