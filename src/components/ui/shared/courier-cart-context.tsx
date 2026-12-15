"use client";

import { createContext, useContext } from "react";
import type { CourierCartContextValue } from "./courier-cart-types";

export const CourierCartContext =
  createContext<CourierCartContextValue | null>(null);

export function useCourierCart() {
  const cart = useContext(CourierCartContext);
  if (!cart)
    throw new Error("useCourierCart must be used within a CourierCartProvider");
  return cart;
}
