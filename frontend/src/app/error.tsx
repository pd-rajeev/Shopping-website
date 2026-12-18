"use client";

export default function CatalogError({ reset }: { reset: () => void }) {
  return (
    <div className="wrap page-space empty-state">
      <h1>We couldn’t load this page</h1>
      <p>Check your connection and try again.</p>
      <button className="button button-dark" onClick={reset}>Try again</button>
    </div>
  );
}
