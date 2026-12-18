"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { CustomerView } from "./customer-dashboard";
import type { OwnerView } from "./owner-dashboard";

type User = { name: string; role: "owner" | "customer" };
const OwnerDashboard = dynamic(() => import("./owner-dashboard").then((module) => module.OwnerDashboard));
const CustomerDashboard = dynamic(() => import("./customer-dashboard").then((module) => module.CustomerDashboard));

export function Account({ owner = false, ownerView = "overview", customerView = "current", returnToCheckout = false }: {
  owner?: boolean; ownerView?: OwnerView; customerView?: CustomerView; returnToCheckout?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const account = useQuery({
    queryKey: ["account"],
    queryFn: async ({ signal }): Promise<User | null> => {
      const response = await fetch("/api/v1/auth/me", { cache: "no-store", signal });
      if (response.status === 401) return null;
      if (!response.ok) throw new Error("Couldn’t check your session.");
      return response.json();
    },
  });

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: data.get("login"), password: data.get("password") }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        setNotice(typeof error.detail === "string" ? error.detail : "Couldn’t sign in. Check your details and try again.");
        return;
      }
      const user: User = await response.json();
      form.reset();
      await account.refetch();
      if (!owner && user.role === "owner") router.push("/owner");
      else if (returnToCheckout && user.role === "customer") router.replace("/checkout");
    } catch {
      setNotice("Couldn’t reach the sign-in service. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/v1/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Sign out failed");
      await Promise.all([["account"], ["owner"], ["customer"]].map((queryKey) =>
        queryClient.cancelQueries({ queryKey }),
      ));
      queryClient.setQueryData(["account"], null);
      queryClient.removeQueries({ queryKey: ["owner"] });
      queryClient.removeQueries({ queryKey: ["customer"] });
      router.replace("/");
    } catch {
      setNotice("Couldn’t sign out. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (account.isPending) return <div className="wrap page-space"><p role="status">Checking your session…</p></div>;
  if (account.isError) return (
    <div className="wrap page-space account-panel">
      <p>Couldn’t check your session.</p>
      <button className="button button-outline" onClick={() => account.refetch()}>Try again</button>
      {owner && <Link className="text-link ml-4" href="/">Back to shop</Link>}
    </div>
  );

  if (owner && account.data?.role === "owner") {
    return <OwnerDashboard name={account.data.name} view={ownerView} signOut={signOut} signingOut={busy} error={notice} />;
  }
  if (!owner && account.data?.role === "customer") {
    return <CustomerDashboard name={account.data.name} view={customerView} signOut={signOut} signingOut={busy} error={notice} />;
  }

  if (account.data) {
    return (
        <div className="wrap page-space account-panel">
          {owner && <Link className="text-link" href="/">Back to shop</Link>}
          <h1>{owner ? "Owner dashboard" : "Your account"}</h1>
          <p>{!owner || account.data.role === "owner" ? `Signed in as ${account.data.name}` : "This page requires an owner account."}</p>
          <button className="button button-outline" onClick={signOut} disabled={busy}>Sign out</button>
          {notice && <p className="form-notice" role="alert">{notice}</p>}
          {!owner && account.data.role === "owner" && <Link className="text-link ml-4" href="/owner">Owner dashboard</Link>}
        </div>
    );
  }

  return (
    <div className="wrap page-space account-panel">
      {owner && <Link className="text-link back-to-shop" href="/">Back to shop</Link>}
      <h1>{owner ? "Owner sign-in" : "Your account"}</h1>
      <form onSubmit={signIn}>
        <label className="field">
          {owner ? "Owner username or email" : "Username, mobile number or email"}
          <input name="login" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={254} required />
        </label>
        <label className="field">Password<input type="password" name="password" autoComplete="current-password" maxLength={256} required /></label>
        {notice && <p className="form-notice" role="alert">{notice}</p>}
        <button className="button button-dark" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
