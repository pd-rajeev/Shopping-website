# Soundarya Readymades

Soundarya Readymades includes a mobile storefront, a guest bag and wishlist, and MongoDB-backed owner and customer dashboards.

## Run the local catalog preview

Use Node.js 22.13 or newer and Python 3.12 with uv. From the repository root, start the API in PowerShell.

```powershell
cd backend
uv sync --locked
$env:SOUNDARYA_DEMO_CATALOG = 'true'
uv run uvicorn app.main:app --reload
```

In a second terminal, start the storefront.

```powershell
cd frontend
npm ci
npm run dev
```

Open [the local storefront](http://localhost:3000) or [API documentation](http://127.0.0.1:8000/docs). The catalog preview serves fictional products and generated photos. Sign-in requires MongoDB mode.

For a pip-based installation, run `python -m pip install -r requirement.txt` from `backend` in your Python environment. The file pins the API's runtime dependencies from `uv.lock`.

## Use a local MongoDB database

If you have the local test accounts, run `backend\start-local.cmd` from the repository root, or `.\start-local.cmd` from `backend`. This starts the API on port 8000 with the `soundarya_local_demo` database. Open the storefront at `http://localhost:3000` so the browser origin matches.

If port 8000 is occupied, start the API with `.\start-local.cmd 8001` and set `SOUNDARYA_API_URL=http://127.0.0.1:8001` in `frontend/.env.local`. Restart Next.js to apply the address.

Set the following values in the API terminal, or in an ignored `backend/.env` file, before starting FastAPI.

```powershell
$env:SOUNDARYA_DEMO_CATALOG = 'false'
$env:SOUNDARYA_MONGO_URI = 'mongodb://127.0.0.1:27017'
$env:SOUNDARYA_MONGO_DATABASE = 'soundarya_local_demo'
$env:SOUNDARYA_SITE_ORIGIN = 'http://localhost:3000'
```

From `backend`, run `uv run python -m app.seed` to add the fictional demo catalog. If you installed with pip, run `python -m app.seed` in that environment. You can rerun the seed command safely because it keeps existing categories, products, and stock quantities.

Run `uv run python -m app.create_owner` from `backend` and supply the credentials at the prompts. Go to [the owner dashboard](http://localhost:3000/owner) to sign in.

To run the same services with Docker, copy `.env.example` to `.env` and run `docker compose up --build`. Create the owner with `docker compose exec api python -m app.create_owner`. The Compose setup is for local development and keeps database access inside the network.

## Manage the store

- Go to **Categories** to add departments or subcategories such as Curtains and Blackout Curtains. Active categories appear on the storefront in sort order.
- Use **Products** to add, edit, schedule or archive a listing in any category. Rename product options to fit the listing, with labels such as Dimensions and Finish. Leave option values blank when the item has one standard version. Upload, replace and reorder photos. The first photo is the storefront thumbnail.
- Use **Inventory** to adjust quantities by SKU and review recent changes. The storefront reports the selected variant’s availability and offers **Notify me** when it sells out.
- Use **Orders → Record order** to enter a sale taken outside the site. Link the customer account to show the order in their account. Record fulfilment, tracking, payment receipts and external refunds there. Inventory adjustments for outside orders are entered separately.
- **Proceed to checkout** collects contact and delivery details from guests and signed-in customers. Website submissions appear in **Orders** as unpaid requests. Confirm availability and order charges before communicating payment details. A request validates current bag availability and leaves inventory available until the store handles fulfilment.
- In **Owner → Delivery fees** (under **More** on mobile), set a default fee and add rates by Indian state or union territory. A state rate overrides the default. Enter 0 for free delivery. With neither rate set, checkout shows that delivery is to be confirmed. New order requests keep the fee quoted at checkout.
- Use **Analytics** to review recorded sales, order statuses, payments and top products. Reports use India Standard Time. A period without orders has empty or zero-valued reports.

Customers can review current and past orders, view tracking and order history, edit their name or email, manage saved addresses, change their password and follow restock alerts from [their account](http://localhost:3000/account). Delivery details recorded on an order are preserved when a saved address is edited.

### Photos and restock email

Uploads are stored as validated WebP files in `backend/media` by default. Set `SOUNDARYA_MEDIA_DIR` to use a different persistent directory. The Compose setup uses a media volume.

Signed-in customers get restock alerts in their account. Automatic email delivery uses a STARTTLS SMTP server. Set `SOUNDARYA_SMTP_HOST`, `SOUNDARYA_SMTP_PORT`, `SOUNDARYA_SMTP_FROM`, and the optional authentication variables `SOUNDARYA_SMTP_USERNAME` and `SOUNDARYA_SMTP_PASSWORD`. Use an ignored local dotenv file or your deployment environment for credentials.

## Verification

Run `uv run --locked python -m pytest` from `backend`. Set `SOUNDARYA_TEST_MONGO_URI` to include the isolated MongoDB and authentication integration tests on a development database server.

From `frontend`, run `npm run typecheck` and `npm run build`. Install Playwright Chromium with `npx playwright install chromium`, then run `npm run test:e2e`. The browser tests start FastAPI in demo mode and serve the built storefront.

## Remaining implementation

Payment gateway integration, automated stock reservations, automatic account activation and the installable PWA are upcoming phases. The [architecture](docs/architecture.md) and [mobile-first brief](Soundarya-Readymades-Mobile-First-Brief.md) describe the complete scope.
