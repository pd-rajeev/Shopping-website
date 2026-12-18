# Soundarya Readymades

Next.js renders the public catalog and serves the touchscreen storefront. FastAPI owns catalog data, account sessions and future order writes. MongoDB is the system of record. The browser accesses the API through a same-origin Next.js rewrite, while Server Components fetch it over the internal API address.

## Catalog and account modes

Use explicitly enabled, read-only demo fixtures to review the storefront before the live catalog is available. MongoDB mode supports owner edits and customer sign-in. The storefront discovers active categories from the catalog. Owner-defined variant labels use the existing size and colour fields so older listings retain their options. Browser-local bag and wishlist state support anonymous browsing. The checkout phase will send SKUs and quantities to the API for server-side pricing and stock checks.

| MongoDB collection | Document shape and indexes |
| --- | --- |
| `categories` | Stable slug, label, description, optional image, parent slug and sort order. Unique slug and compound parent/order index. |
| `products` | Unique slug, category slug, images, description, minor-unit base price, featured flag and publication date. Bounded variants contain SKU, size, colour, stock and optional price override. Unique multikey SKU index across products, model validation within each document, and a category/publication index. |
| `users` | Normalized login identifier, Argon2id hash, display name, role and creation time. Customer documents also store their profile and bounded address book. Unique login index. Owner provisioning is a private CLI operation. |
| `sessions` | SHA-256 digest of an opaque token, user ID and expiry. Unique digest and TTL cleanup indexes. Expiry is checked on every request. |
| `login_limits` | Per-window counters keyed by a hash of the login identifier or the connection address, with TTL cleanup. |
| `orders` | Order number, optional linked customer ID, product and delivery snapshots, totals, tracking, fulfilment, payment and return events. Unique order and request IDs and indexes for customer history and reporting dates. |
| `restock_watches` | Product and variant identifiers, customer or email recipient, readiness and delivery state. Indexed for deduplication and expiry. |

## Initial API contract

| Endpoint | Result |
| --- | --- |
| `GET /healthz` | API readiness and whether fixtures are active. |
| `GET /api/v1/categories` | Categories ordered for navigation. |
| `GET /api/v1/products` | Published products, total count, bounded pagination, and optional query, category, size, availability, featured and sort filters. |
| `GET /api/v1/products/{slug}` | Published product details and variant availability. Returns 404 for an unknown or unpublished product. |
| `POST /api/v1/auth/login` | Validates credentials and issues a short-lived HttpOnly session cookie. The browser submits from the configured storefront origin. |
| `GET /api/v1/auth/me` | Returns the current user and role, or 401. |
| `POST /api/v1/auth/logout` | Revokes the current session and expires the cookie. |
| `GET /api/v1/owner/overview` | Owner-only counts for catalog, inventory and customers. |
| `/api/v1/owner/categories`, `/api/v1/owner/products` | Owner listing and catalog edits with revisions. Positive stock changes can release restock alerts. |
| `POST /api/v1/owner/images` | Validates and stores uploaded catalog photos as WebP. |
| `/api/v1/owner/orders` | Owner order recording and separate fulfilment, tracking, payment and return updates. Recorded outside orders use separate manual inventory adjustments. |
| `GET /api/v1/owner/analytics` | Reports based on recorded orders, payments and refunds in India Standard Time. |
| `/api/v1/account/profile`, `/api/v1/account/addresses`, `/api/v1/account/orders` | Customer profile updates, saved addresses and the signed-in customer’s orders. |
| `POST /api/v1/products/{slug}/restock` | Records an alert for an unavailable variant. Signed-in customers can follow it from their account. |

## Implementation and acceptance

| Phase | Acceptance |
| --- | --- |
| Foundation | API boots with a database or explicit demo settings. Production rejects demo data and requires secure configuration. Owner credentials are provisioned privately, sessions expire, unauthorized users cannot read owner data. |
| Catalog operations | Owner can persist categories and products, validate distinct SKUs and adjust stock with an auditable history. Uploads have validated image files and a recorded order. |
| Storefront | Shoppers can find items, share filter URLs, browse galleries and choose an available variant at 320 CSS pixels or wider. |
| Bag and checkout | Guest can complete a test payment. The backend validates totals, coupons and stock, and verifies provider results before confirming an order. |
| Account activation | Paid guests verify their mobile number and claim the order. Repeated attempts reuse valid profiles and orders. |
| Fulfilment | Owner and customer see authorized order views. Order transitions follow the workflow and emit timestamped history. |
| Shipping, invoices and notifications | Eligible orders produce historical invoices and recorded shipments. Events enqueue deduplicated notifications with retry. |
| Returns, offers, reviews and analytics | Eligibility, coupon limits, verified purchase and date-bound reporting are enforced against stored data. |
| Customization, PWA and SEO | Configurable settings render correctly, public URLs have metadata and private responses stay out of offline caches. |
| Release | Automated tests and real-device checks cover stock races, payment retries, data isolation and the customer and owner mobile workflows. |
