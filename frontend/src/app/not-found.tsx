import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap page-space empty-state">
      <h1>Page unavailable</h1>
      <Link href="/shop" className="button button-dark">Browse the collection</Link>
    </div>
  );
}
