"use client";

import { Heart } from "lucide-react";
import { toggleWishlist, useShopState } from "./shop-state";

export function WishlistButton({ slug, name }: { slug: string; name: string }) {
  const saved = useShopState().wishlist.includes(slug);
  return (
    <button
      type="button"
      className="icon-control wishlist-control"
      aria-label={`${saved ? "Remove" : "Save"} ${name} ${saved ? "from" : "to"} wishlist`}
      aria-pressed={saved}
      onClick={() => toggleWishlist(slug)}
    >
      <Heart aria-hidden="true" fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
