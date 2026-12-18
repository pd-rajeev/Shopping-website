"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatPrice } from "@/lib/catalog";
import { api, deliveryRegions, save, type AddressBook, type Line, type Profile } from "@/lib/management";
import { AddressText, Empty, Notice } from "./management-ui";
import { removeSubmittedItems, useShopState, type BagLine } from "./shop-state";

type CheckoutAmounts = { subtotal_minor: number; delivery_fee_minor: number | null; estimated_total_minor: number | null };
type Quote = CheckoutAmounts & { items: Line[]; quote_key: string };
type Receipt = CheckoutAmounts & { number: string; linked_to_account: boolean };
type CartAttempt = { key: string; id: string };
type Delivery = {
  building: string; line1: string; line2: string; area: string; city: string;
  district: string; state: string; postal_code: string;
};
type OrderRequest = {
  request_id: string; quote_key: string; items: BagLine[];
  contact: { name: string; email: string; phone: string };
  address: Delivery | null; saved_address_id: string | null; address_type: string;
  delivery_instructions: string; link_to_account: boolean;
};

const PENDING_ORDER = "soundarya.checkout-request.v1";

function storedAttempt(key: string): CartAttempt {
  try {
    const attempt: CartAttempt | null = JSON.parse(sessionStorage.getItem(PENDING_ORDER) || "null");
    if (attempt?.key === key && /^[0-9a-f-]{36}$/i.test(attempt.id)) return attempt;
  } catch {
    // The current checkout also keeps its retry ID in memory.
  }
  const attempt = { key, id: crypto.randomUUID() };
  try { sessionStorage.setItem(PENDING_ORDER, JSON.stringify(attempt)); } catch {}
  return attempt;
}

export function Checkout() {
  const { bag } = useShopState();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  return (
    <>
      {!receipt && <Link href="/bag" className="text-link checkout-back"><ArrowLeft size={16} aria-hidden="true" /> Back to bag</Link>}
      {receipt ? <Confirmation receipt={receipt} /> : <>
        <h1>Checkout</h1>
        {bag.length ? <CheckoutForm bag={bag} onComplete={setReceipt} /> : (
          <Empty title="Your bag is empty"><Link href="/shop" className="button button-dark">Browse the collection</Link></Empty>
        )}
      </>}
    </>
  );
}

function CheckoutForm({ bag, onComplete }: { bag: BagLine[]; onComplete: (receipt: Receipt) => void }) {
  const cache = useQueryClient();
  const attempt = useRef<CartAttempt | null>(null);
  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);
  const [selectedState, setSelectedState] = useState("");
  const account = useQuery({
    queryKey: ["account"],
    queryFn: async ({ signal }): Promise<{ name: string; role: "owner" | "customer" } | null> => {
      const response = await fetch("/api/v1/auth/me", { cache: "no-store", signal });
      if (response.status === 401) return null;
      if (!response.ok) throw new Error("Couldn’t check your session.");
      return response.json();
    },
  });
  const signedIn = account.data?.role === "customer";
  const profile = useQuery({
    queryKey: ["customer", "profile"], enabled: signedIn,
    queryFn: ({ signal }) => api<Profile>("/account/profile", { signal }),
  });
  const addresses = useQuery({
    queryKey: ["customer", "addresses"], enabled: signedIn,
    queryFn: ({ signal }) => api<AddressBook>("/account/addresses", { signal }),
  });
  const regions = useQuery({ queryKey: ["delivery-regions"], queryFn: deliveryRegions, staleTime: Infinity });
  const savedAddresses = signedIn ? addresses.data?.items ?? [] : [];
  const saved = savedAddresses.find((item) => item.id === (selectedAddress ?? addresses.data?.default_id));
  const deliveryState = saved?.state ?? selectedState;
  const quote = useQuery({
    queryKey: ["checkout", "quote", bag, deliveryState],
    queryFn: ({ signal }) => api<Quote>("/checkout/quote", {
      method: "POST", signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: bag, state: deliveryState || null }),
    }),
    retry: false,
  });
  const submit = useMutation({
    mutationFn: (data: OrderRequest) => save<Receipt>("/checkout/orders", "POST", data),
    onSuccess: (result, request) => {
      onComplete(result);
      removeSubmittedItems(request.items);
      try { sessionStorage.removeItem(PENDING_ORDER); } catch {}
      if (result.linked_to_account) void cache.invalidateQueries({ queryKey: ["customer", "orders"] });
    },
    onError: () => { void quote.refetch(); },
  });
  const ready = !!deliveryState && quote.isSuccess && !quote.isFetching && !submit.isPending;

  function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || !quote.data) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const key = JSON.stringify(bag.map(({ sku, slug, quantity }) => [sku, slug, quantity]).sort());
    if (attempt.current?.key !== key) attempt.current = storedAttempt(key);
    submit.mutate({
      request_id: attempt.current.id, quote_key: quote.data.quote_key, items: bag,
      contact: { name: value("name"), email: value("email"), phone: value("phone") },
      address: saved ? null : {
        building: value("building"), line1: value("street"), line2: value("landmark"),
        area: value("area"), city: value("city"), district: value("district"),
        state: value("state"), postal_code: value("postal_code"),
      },
      saved_address_id: saved?.id ?? null, address_type: saved?.label || value("address_type"),
      delivery_instructions: value("instructions"), link_to_account: signedIn,
    });
  }

  if (account.isPending || (signedIn && (profile.isPending || addresses.isPending))) {
    return <p role="status">Loading checkout…</p>;
  }
  const phone = /^(?:\+91)?[6-9][0-9]{9}$/.test(profile.data?.login ?? "") ? profile.data?.login : saved?.phone;
  const currentQuote = quote.isSuccess ? quote.data : null;
  return (
    <form className="checkout-grid" onSubmit={placeOrder}>
      <div className="manage-stack">
        <section className="manage-panel checkout-panel" aria-labelledby="checkout-contact">
          <h2 id="checkout-contact">Contact details</h2>
          {!signedIn && <Link className="text-link checkout-sign-in" href="/account?next=checkout">Sign in to use a saved address</Link>}
          <div className="manage-form-grid">
            <label className="field manage-span">Full name<input name="name" autoComplete="name" defaultValue={profile.data?.name || (signedIn ? account.data?.name : "")} maxLength={100} required /></label>
            <label className="field">Mobile number<input name="phone" type="tel" autoComplete="tel" defaultValue={phone} pattern="(?:\+91)?[6-9][0-9]{9}" required /></label>
            <label className="field">Email address<input name="email" type="email" autoComplete="email" defaultValue={profile.data?.email ?? ""} maxLength={254} required /></label>
          </div>
        </section>
        <section className="manage-panel checkout-panel" aria-labelledby="checkout-delivery">
          <h2 id="checkout-delivery">Delivery address</h2>
          {signedIn && addresses.isError && <p className="manage-muted">Saved addresses are unavailable. You can enter your delivery address below.</p>}
          {savedAddresses.length > 0 && <label className="field">Choose an address<select value={saved?.id ?? ""} onChange={(event) => setSelectedAddress(event.target.value)}>
            <option value="">Enter a new address</option>
            {savedAddresses.map((address) => <option key={address.id} value={address.id}>{address.label} · {address.line1}, {address.city}</option>)}
          </select></label>}
          {saved ? <AddressText address={saved} /> : <div className="manage-form-grid">
            <label className="field">House or flat number<input name="building" autoComplete="shipping address-line1" maxLength={100} required /></label>
            <label className="field">Street<input name="street" autoComplete="shipping address-line2" maxLength={160} required /></label>
            <label className="field">Area<input name="area" autoComplete="shipping address-level3" maxLength={100} required /></label>
            <label className="field">Landmark <small>(optional)</small><input name="landmark" maxLength={160} /></label>
            <label className="field">City<input name="city" autoComplete="shipping address-level2" maxLength={80} required /></label>
            <label className="field">District <small>(optional)</small><input name="district" maxLength={80} /></label>
            <label className="field">State or union territory<select name="state" autoComplete="shipping address-level1"
              value={selectedState} onChange={(event) => setSelectedState(event.target.value)} required>
              <option value="">{regions.isPending ? "Loading states…" : "Choose a state or union territory"}</option>
              {regions.data?.map(({ code, name }) => <option key={code} value={name}>{name}</option>)}
            </select></label>
            <label className="field">PIN code<input name="postal_code" autoComplete="shipping postal-code" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} required /></label>
            <label className="field">Country<input value="India" readOnly autoComplete="shipping country-name" /></label>
            <label className="field">Address type<select name="address_type" defaultValue="Home"><option>Home</option><option>Work</option><option>Other</option></select></label>
          </div>}
          {!saved && regions.isError && <><Notice error={regions.error} /><button type="button" className="text-link" onClick={() => void regions.refetch()}>Retry loading states</button></>}
          <label className="field checkout-instructions">Delivery instructions <small>(optional)</small><textarea name="instructions" rows={2} maxLength={500} /></label>
        </section>
      </div>
      <aside className="manage-panel checkout-panel checkout-summary" aria-labelledby="checkout-summary">
        <h2 id="checkout-summary">Order summary</h2>
        {quote.isPending && <p role="status">Checking prices and availability…</p>}
        <Notice error={quote.error || submit.error} />
        {quote.isError && <Link href="/bag" className="text-link">Review shopping bag</Link>}
        {currentQuote && <>
          <ul className="manage-list">
            {currentQuote.items.map((item) => (
              <li key={item.sku}><div><strong>{item.name}</strong><small>{[item.color !== "Standard" && item.color, item.size !== "Standard" && item.size, `Qty ${item.quantity}`].filter(Boolean).join(" · ")}</small></div><strong>{formatPrice(item.line_minor)}</strong></li>
            ))}
          </ul>
          <dl className="order-amounts" aria-live="polite">
            <div><dt>Items subtotal</dt><dd>{formatPrice(currentQuote.subtotal_minor)}</dd></div>
            <div><dt>Delivery fee</dt><dd>{!deliveryState ? "Choose a state" : currentQuote.delivery_fee_minor === null
              ? "To be confirmed" : currentQuote.delivery_fee_minor === 0 ? "Free" : formatPrice(currentQuote.delivery_fee_minor)}</dd></div>
            {currentQuote.estimated_total_minor !== null && <div><dt>Estimated total</dt><dd>{formatPrice(currentQuote.estimated_total_minor)}</dd></div>}
          </dl>
        </>}
        <p className="checkout-notice">Soundarya Readymades will contact you to confirm availability, final charges and payment details.</p>
        <button className="button button-dark" disabled={!ready}>{submit.isPending ? "Submitting…" : "Submit order request"}</button>
      </aside>
    </form>
  );
}

function Confirmation({ receipt }: { receipt: Receipt }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <section className="empty-state checkout-confirmation" aria-labelledby="checkout-received">
      <CheckCircle2 size={34} aria-hidden="true" />
      <h1 id="checkout-received" tabIndex={-1} ref={heading}>Order request received</h1>
      <p>Order reference <strong>{receipt.number}</strong></p>
      <p>{receipt.estimated_total_minor === null
        ? `Items subtotal ${formatPrice(receipt.subtotal_minor)}.`
        : `Estimated total including delivery ${formatPrice(receipt.estimated_total_minor)}.`} We’ll use your contact details to confirm delivery and payment.</p>
      <div className="manage-buttons">
        {receipt.linked_to_account && <Link href="/account/orders" className="button button-dark">View current orders</Link>}
        <Link href="/shop" className={`button ${receipt.linked_to_account ? "button-outline" : "button-dark"}`}>Continue shopping</Link>
      </div>
    </section>
  );
}
