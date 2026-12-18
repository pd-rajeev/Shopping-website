"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";

export type BagLine = { sku: string; slug: string; quantity: number };
type ShopState = { bag: BagLine[]; wishlist: string[] };
const EMPTY: ShopState = { bag: [], wishlist: [] };
const KEY = "soundarya.shop.v1";
let lastSerialized: string | null | undefined;
let lastState = EMPTY;
let storageAvailable = true;
const updates = new EventTarget();

function readState(): ShopState {
  if (!storageAvailable) return lastState;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === lastSerialized) return lastState;
    lastSerialized = raw;
    lastState = EMPTY;
    if (!raw) return lastState;
    const value = JSON.parse(raw) as Partial<ShopState> | null;
    lastState = {
      bag: Array.isArray(value?.bag) ? value.bag.filter((line) =>
        line && typeof line.sku === "string" && typeof line.slug === "string" &&
        Number.isSafeInteger(line.quantity) && line.quantity > 0,
      ).slice(0, 30) : [],
      wishlist: Array.isArray(value?.wishlist) ? value.wishlist.filter(
        (slug) => typeof slug === "string",
      ).slice(0, 60) : [],
    };
    return lastState;
  } catch {
    storageAvailable = false;
    return lastState;
  }
}

function saveState(state: ShopState) {
  try {
    lastSerialized = JSON.stringify(state);
    localStorage.setItem(KEY, lastSerialized);
  } catch {
    // Preserve a usable in-memory bag when browser storage is disabled.
    storageAvailable = false;
  }
  lastState = state;
  updates.dispatchEvent(new Event("change"));
}

function subscribe(onChange: () => void) {
  updates.addEventListener("change", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    updates.removeEventListener("change", onChange);
    window.removeEventListener("storage", onChange);
  };
}

const serverState = () => EMPTY;
const ShopContext = createContext<ShopState>(EMPTY);

export function ShopProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(subscribe, readState, serverState);
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }));
  return (
    <QueryClientProvider client={queryClient}>
      <ShopContext.Provider value={state}>{children}</ShopContext.Provider>
    </QueryClientProvider>
  );
}

export function useShopState() {
  return useContext(ShopContext);
}

export function toggleWishlist(slug: string) {
  const state = readState();
  const wishlist = state.wishlist.includes(slug)
    ? state.wishlist.filter((item) => item !== slug)
    : [slug, ...state.wishlist].slice(0, 60);
  saveState({ ...state, wishlist });
}

export function addToBag(slug: string, sku: string, available: number): string {
  const state = readState();
  const existing = state.bag.find((line) => line.sku === sku);
  if (available <= (existing?.quantity ?? 0)) return "Your bag already contains the available quantity.";
  if (!existing && state.bag.length >= 30) return "Your bag has reached its item limit.";
  const bag = existing
    ? state.bag.map((line) => line.sku === sku ? { ...line, quantity: line.quantity + 1 } : line)
    : [...state.bag, { slug, sku, quantity: 1 }];
  saveState({ ...state, bag });
  return "Added to your bag.";
}

export function setBagQuantity(sku: string, quantity: number) {
  const state = readState();
  saveState({
    ...state,
    bag: quantity < 1
      ? state.bag.filter((line) => line.sku !== sku)
      : state.bag.map((line) => line.sku === sku ? { ...line, quantity } : line),
  });
}

export function removeSubmittedItems(items: BagLine[]) {
  const state = readState();
  const submitted = new Map(items.map((line) => [line.sku, line]));
  const bag = state.bag.flatMap((line) => {
    const match = submitted.get(line.sku);
    if (match?.slug !== line.slug) return [line];
    const quantity = line.quantity - match.quantity;
    return quantity > 0 ? [{ ...line, quantity }] : [];
  });
  saveState({ ...state, bag });
}
