
# PROJECT: SOUNDARYA READYMADES – PREMIUM FASHION E-COMMERCE PLATFORM

Act as a senior full-stack architect, e-commerce specialist, UI/UX designer, database architect, security engineer and QA engineer.

Build a complete, production-ready, premium fashion e-commerce website for the following business:

Business Name: Soundarya Readymades
Instagram: https://www.instagram.com/_soundarya__readymades_

The website must allow customers to browse and purchase clothing online and allow the business owner to manage products, inventory, customers, orders, payments, deliveries, promotions and business operations.

Do not build a basic template, unfinished prototype or generic admin dashboard. Build a polished, fully functional, scalable e-commerce application suitable for real business operations.

Design and test phone layouts from the first implementation phase. A customer must be able to find a product, check out as a guest and track an order on a phone. The owner must be able to manage orders, products and inventory on a phone. Adapt the same workflows for tablets and desktops. Apply the mobile requirements in section 28 and acceptance checks in section 33 throughout the project.

## 1. TECHNOLOGY STACK

Frontend:
- Next.js with TypeScript
- Tailwind CSS
- shadcn/ui components where appropriate
- Framer Motion for subtle animations
- TanStack Query for server-state management
- React Hook Form with Zod validation
- Recharts for analytics
- Progressive Web App support

Backend:
- Python
- FastAPI
- Pydantic
- REST APIs
- Automatic Swagger/OpenAPI documentation
- Asynchronous database operations

Database:
- MongoDB
- Appropriate indexes, validation and aggregation pipelines
- Proper inventory and order consistency mechanisms

Supporting services:
- Redis for caching, rate limiting and background jobs
- Celery for asynchronous notifications and background processing
- Cloudinary or S3-compatible storage for product images
- Razorpay integration for Indian online payments
- Email notification service
- Optional WhatsApp Business API and SMS integrations
- Docker and Docker Compose
- Environment-based configuration
- GitHub Actions for automated testing and deployment

Use current stable and mutually compatible package versions. Avoid deprecated libraries.

## 2. USER PERSONAS

The application must have exactly two primary personas:

1. OWNER
2. CUSTOMER

Guests are unauthenticated shoppers, not an additional administrative role.

Implement strict role-based access control at both frontend and backend levels.

## 3. BRANDING AND UI DESIGN

Create a distinctive premium Indian fashion boutique identity.

Colour palette:
- Primary background: #F5EFE6
- Secondary background: #FFF9F2
- Primary text: #333333
- Secondary text: #666666
- Accent colour: #A48C73
- Premium accent: #796347
- Card background: #FFFFFF

Typography:
- Elegant serif font such as Cormorant Garamond for major headings.
- Inter or DM Sans for body text and interface elements.

Design requirements:
- Premium, minimalist, editorial fashion style.
- Professional clothing photography.
- Generous white space.
- Clean product cards.
- Subtle shadows.
- Smooth transitions and animations.
- Responsive layouts.
- Excellent mobile shopping experience.
- Layouts designed from 320 CSS pixels upward, with readable content, 16 px or larger form inputs at default zoom and at least 44 × 44 CSS pixel touch targets for primary actions and icon controls.
- Visible keyboard focus, accessible names for icon-only controls and reduced-motion support.
- Layouts that support text enlargement and browser zoom without page-level horizontal scrolling on phone screens.
- Accessible colour contrast.
- Skeleton loading states.
- Meaningful empty states.
- Clear success and error messages.
- No excessive gradients, animations or decorative elements.
- Consistent design across customer and owner interfaces.

All product images, business contact details, social links and promotional content must be configurable by the owner.

Do not invent business details or use Instagram product photographs without permission.

## 4. CUSTOMER STOREFRONT

Build the following pages:

- Home
- Shop All
- Men's Wear
- Women's Wear
- Categories
- Collections
- New Arrivals
- Best Sellers
- Offers
- Product Details
- Search Results
- Wishlist
- Shopping Cart
- Checkout
- Payment Success
- Payment Failure
- Track Order
- Customer Login
- Account Activation
- Forgot Password
- My Account
- My Orders
- Saved Addresses
- Returns and Exchanges
- About Us
- Contact Us
- FAQs
- Shipping Policy
- Return and Refund Policy
- Privacy Policy
- Terms and Conditions

## 5. PREMIUM HOME PAGE

Include:

- Configurable announcement bar.
- Soundarya Readymades logo.
- Navigation menu.
- Men's and women's collections.
- Search, wishlist, account and shopping bag icons.
- Large fashion hero banner with configurable images.
- Shop by category.
- New arrivals.
- Trending collections.
- Best sellers.
- Featured products.
- Seasonal collections.
- Promotional banners.
- Recently viewed products.
- Genuine customer reviews.
- Instagram link or authorized Instagram integration.
- WhatsApp contact button.
- Newsletter subscription.
- Complete footer.

Allow the owner to manage home page banners, featured collections, offers and section visibility from the dashboard.

On phones, keep search and the shopping bag visible in a compact header. Give the hero one prominent action and an owner-configurable mobile crop or focal point. Place category browsing near the top of the page and keep the announcement readable when it wraps to multiple lines.

Do not hardcode promotional claims, discounts or delivery guarantees.

## 6. PRODUCT CATEGORIES

Support dynamic categories and unlimited subcategories.

Initial example categories:

Men's Wear:
- Shirts
- T-shirts
- Jeans
- Trousers
- Kurtas
- Formal Wear
- Casual Wear
- Ethnic Wear
- Shorts
- Festive Wear

Women's Wear:
- Sarees
- Kurtis
- Kurta Sets
- Salwar Suits
- Dresses
- Tops
- Leggings
- Jeans
- Ethnic Wear
- Party Wear
- Festive Wear

Allow the owner to add, edit, reorder, activate and deactivate categories.

Allow future expansion into kids' wear and accessories without changing the core application architecture.

## 7. PRODUCT MANAGEMENT

The owner must be able to:

- Add products.
- Edit products.
- Duplicate products.
- Archive products.
- Upload multiple images for a single product.
- Drag and reorder images.
- Select a primary product image.
- Upload colour-specific images.
- Add optional product videos.
- Set product title and description.
- Configure brand.
- Select gender and category.
- Select multiple collections.
- Manage fabric and material.
- Add wash-care instructions.
- Add size chart and measurements.
- Configure sizes.
- Configure colours.
- Generate unique SKUs.
- Set MRP and selling price.
- Configure discount prices.
- Set product and variant stock.
- Configure shipping weight and dimensions.
- Add SEO title and description.
- Set product tags.
- Schedule product publication.
- Mark products as featured, trending or new arrivals.
- Import and export products using CSV or Excel.

Support multiple product variants.

Example:

Product: Cotton Kurti
Colour: Beige, Black, Pink
Size: S, M, L, XL, XXL

Each size and colour combination must have an independent SKU, inventory count, optional image and optional price override.

Never allow a customer to purchase more than the available stock.

## 8. IMAGE MANAGEMENT

Implement a professional image-uploading system.

Requirements:
- Multiple images per dress.
- Drag-and-drop image upload.
- Bulk image upload.
- Image preview.
- Upload progress.
- Automatic image compression.
- WebP or AVIF optimization.
- Responsive image delivery.
- Image validation.
- Image deletion and reordering.
- Product image zoom.
- Fullscreen image gallery.
- Swipeable galleries on mobile.
- Lazy loading.

Reserve space for images before they load and deliver appropriately sized files for each layout. Prioritize the initial hero or lead product image and defer off-screen imagery. On phones, pair swiping with labelled previous and next controls, an image count and a clear fullscreen exit. Preserve vertical scrolling around the gallery and browser zoom.

Store image metadata and URLs in MongoDB.

Use external object storage or a managed image service for actual image files, rather than storing large base64 images in MongoDB.

## 9. ADVANCED SEARCH AND FILTERS

Implement fast product search with:

- Search suggestions.
- Autocomplete.
- Product name search.
- Category search.
- SKU search where appropriate.
- Tag search.
- Synonym support.
- Typo tolerance where supported.
- Recent searches.
- Search result counts.

Filters:
- Gender.
- Category.
- Subcategory.
- Price range.
- Size.
- Colour.
- Fabric.
- Brand.
- Availability.
- Discount.
- Occasion.
- Rating.
- Collection.

Sorting:
- Newest first.
- Price low to high.
- Price high to low.
- Popularity.
- Best selling.
- Top rated.
- Highest discount.

Filters must be combinable and reflected in URL query parameters.

On mobile, show a clean filter drawer and sorting controls.

- Put Filter and Sort near the results count and show active filters as removable chips.
- Open filters in a scrollable bottom sheet with reachable Apply and Clear all actions. Support keyboard dismissal, contain focus while open and restore focus to the trigger when closed.
- Apply staged filter changes together. Closing the sheet discards unapplied changes. Applying filters or changing sort updates the URL so reloads, shared links and browser Back restore the committed selection.
- Use a flexible product grid that keeps names and prices readable at narrow widths and enlarged text sizes.

## 10. PRODUCT DETAILS PAGE

Include:

- Multiple product images.
- Image gallery and zoom.
- Product name.
- Selling price.
- MRP.
- Actual discount percentage.
- Product availability.
- Size selector.
- Colour selector.
- Quantity selector.
- Size guide.
- Product description.
- Fabric details.
- Wash-care instructions.
- Delivery PIN code checker.
- Estimated delivery date.
- Return eligibility.
- Add to Cart.
- Buy Now.
- Add to Wishlist.
- Share Product.
- Related products.
- Recently viewed products.
- Verified purchase reviews.

Disable unavailable product variants.

On phones, place the gallery, price, variant choices and availability before the longer product details. Keep Add to Cart visible in a bottom action bar and direct shoppers to any missing required selections. Announce cart updates and stock changes in text and to screen readers. Leave enough space for device insets, other controls and the final page content.

## 11. SHOPPING CART

Implement:

- Guest shopping cart.
- Persistent customer cart.
- Quantity updates.
- Product removal.
- Save for later.
- Variant information.
- Coupon application.
- Subtotal.
- Applicable discounts.
- Shipping fee.
- Applicable taxes.
- Final payable amount.
- Free-shipping threshold indicator when enabled.
- Automatic stock and price revalidation.

Merge the guest cart with the customer cart after successful login.

Never trust pricing, discounts or payment amounts calculated only on the frontend.

On phones, keep each item's name, variant, quantity, price and removal action readable without scrolling sideways. Make the total and checkout action easy to find. Show price or stock changes next to the affected items.

## 12. GUEST CHECKOUT

Customers must be able to place their first order without creating an account beforehand.

Checkout fields:

- Full name.
- Mobile number.
- Email address.
- House or flat number.
- Street.
- Landmark (optional).
- Area.
- City.
- District (optional).
- State.
- Country.
- PIN code.
- Address type: Home or Work.
- Optional delivery instructions.

Checkout stages:

1. Cart review.
2. Contact details.
3. Delivery address.
4. Shipping method.
5. Coupon and order summary.
6. Online payment.
7. Payment verification.
8. Order confirmation.

Validate mobile numbers, email addresses, PIN codes and mandatory fields.

Require explicit acceptance of applicable policies.

Keep optional promotional consent separate.

Allow guest checkout even when the customer is not signed in.

- Use a single-column form on phones with visible labels, clear progress and errors next to the fields. Focus the first invalid field on submission and retain entered values when validation fails or a shopper moves between stages.
- Use appropriate autocomplete values and keyboard hints, including a telephone keypad for the mobile number and a numeric keypad for the PIN code.
- Keep the amount payable visible alongside an expandable cost breakdown. Keep form fields and actions reachable when the software keyboard is open.
- Handle returns from supported payment flows, including UPI app handoff, cancellation and retry. Restore the order context and show the verified payment status when the shopper returns or refreshes.

## 13. AUTOMATIC CUSTOMER ACCOUNT CREATION

This is a mandatory feature.

When a new guest customer successfully places an online paid order:

1. Verify successful payment on the backend.
2. Verify the customer's mobile number using OTP.
3. Check whether a customer account already exists.
4. If no matching verified customer exists, create a customer profile.
5. Use the verified mobile number as the login ID.
6. Save the customer's name, email and delivery address.
7. Associate the paid order with the verified customer.
8. Send an account activation message.
9. Allow the customer to set their permanent password.
10. Allow future logins using mobile number and password, or mobile OTP.

If a temporary password workflow is required:
- Generate a unique, cryptographically random temporary password.
- Mark the account as requiring password change.
- Give the temporary credential a short expiry.
- Force a password change on first login.
- Invalidate the temporary credential after use.

Never use 123456789 as a shared production password.

The password 123456789 may only be used for isolated local development dummy accounts.

If the mobile number already belongs to a customer, require ownership verification before attaching guest orders or exposing account information.

Avoid duplicate customer accounts using normalized mobile numbers and unique database indexes.

Never store plaintext passwords.

## 14. CUSTOMER ACCOUNT

Build a premium customer dashboard containing:

- Welcome section.
- Current orders.
- Recent orders.
- Past orders.
- Order tracking.
- Order details.
- Saved addresses.
- Wishlist.
- Profile details.
- Password management.
- Logout.

Customers must be able to:
- Edit their name and email.
- Change their mobile number after verification.
- Add multiple addresses.
- Edit and delete addresses.
- Set a default address.
- View invoices.
- Download invoices.
- Cancel eligible orders.
- Request returns or exchanges.
- Reorder previous purchases.
- Contact customer support.
- Review delivered products.
- Request account deletion.

Editing a saved address must not change the historical delivery address of an existing order.

## 15. ORDER MANAGEMENT AND TRACKING

Keep payment status, fulfilment status, cancellation status and return/refund status independent.

Fulfilment workflow:

Order Placed
-> Confirmed
-> Packing
-> Ready to Ship
-> Shipped / In Transit
-> Out for Delivery
-> Delivered

Additional workflows:
- Cancelled.
- Delivery failed.
- Return requested.
- Return approved.
- Return rejected.
- Return received.
- Exchange requested.
- Exchange processing.
- Refunded.

Owner must be able to:
- View all orders.
- View new orders.
- Confirm orders.
- Reject or cancel orders with a reason.
- Update fulfilment status.
- Add courier provider.
- Add tracking number.
- Add tracking URL.
- Add delivery notes.
- Add estimated delivery date.
- Print packing slips.
- Generate invoices.
- Initiate eligible refunds.
- Export orders.
- View order history.

Every order status change must create a timestamped history entry with:
- Previous status.
- New status.
- Changed by.
- Change timestamp.
- Customer-facing note.
- Optional private owner note.

Customer must see the latest customer-facing status and visual order timeline.

Use reliable status refresh through polling or server-sent events.

Send notifications for important updates.

Never allow invalid status transitions.

## 16. ONLINE PAYMENT INTEGRATION

Integrate Razorpay with test and production configurations.

Support available payment methods such as:
- UPI.
- Debit cards.
- Credit cards.
- Net banking.
- Wallets where supported.

Implement:
- Server-side payment order creation.
- Correct INR amount conversion.
- Payment signature verification.
- Verified payment webhooks.
- Idempotent webhook handling.
- Payment reconciliation.
- Payment retry.
- Failed payment handling.
- Duplicate payment protection.
- Full and partial refunds where appropriate.

Do not mark an order as successfully paid based solely on client-side callbacks.

Mark payment as successful only after trusted server-side verification.

Never store raw card details, CVV or payment credentials.

Use time-limited stock reservations during checkout, release expired reservations and handle delayed payment confirmations safely.

Cash on Delivery must be an optional feature controlled by the owner and disabled by default.

## 17. OWNER LOGIN AND SECURITY

Create a separate owner login experience.

Requirements:
- Secure owner authentication.
- Strong password policy.
- Optional two-factor authentication.
- Login rate limiting.
- Secure password reset.
- Session management.
- Audit logs.
- Role-based route protection.
- Token expiry and rotation where appropriate.

Do not expose owner registration publicly.

Provide a secure setup process to create the initial owner account.

## 18. OWNER BUSINESS DASHBOARD

Build a professional management dashboard.

Summary cards:
- Total orders.
- Today's orders.
- Pending orders.
- Confirmed orders.
- Packing orders.
- In-transit orders.
- Delivered orders.
- Cancelled orders.
- Total revenue.
- Today's revenue.
- Monthly revenue.
- Total customers.
- New customers.
- Total products.
- Low-stock products.
- Out-of-stock products.

Analytics:
- Sales over time.
- Orders over time.
- Revenue by category.
- Men's vs women's wear sales.
- Best-selling products.
- Best-selling sizes.
- Best-selling colours.
- Order status distribution.
- Average order value.
- Repeat customer rate.
- Returning vs new customers.
- Payment success rate.
- Refund and cancellation rates.
- Sales by payment method.
- Sales by location where sufficient data exists.

Date filters:
- Today.
- Yesterday.
- Last 7 days.
- Last 30 days.
- This month.
- Previous month.
- Custom range.

Use Asia/Kolkata timezone for daily business reporting.

Clearly distinguish gross sales, discounts, refunds, net sales, taxes and shipping charges.

Use actual database data. Never display fake business analytics in production.

On phones, put orders, inventory and products within easy reach from a collapsible owner menu. Reflow summary cards and charts and make chart values available in text. Show key fields and actions in compact order and inventory rows with details available on demand. Keep any essential wide table scrollable within its own region. Make fulfilment updates, stock adjustments and product image uploads usable with touch controls.

## 19. INVENTORY MANAGEMENT

Implement:
- Product-wise inventory.
- Variant-wise inventory.
- Available stock.
- Reserved stock.
- Low-stock alerts.
- Out-of-stock notifications.
- Stock adjustment history.
- Stock reconciliation.
- Inventory import and export.
- Automatic stock deduction.
- Safe stock restoration after eligible cancellations or received returns.

Prevent overselling using atomic inventory operations and MongoDB transactions where necessary.

Do not restore stock automatically for damaged or unsellable returns.

## 20. SHIPPING AND DELIVERY

Implement configurable shipping settings:

- Standard delivery.
- Express delivery where available.
- Local delivery.
- PIN code-based serviceability.
- Flat-rate shipping.
- Free shipping above a configurable amount.
- Weight-based shipping.
- Region-based shipping.
- Estimated delivery duration.

Support manual shipping initially.

Create an integration layer for Shiprocket or other supported courier services without tightly coupling the application to a single provider.

Courier integration features where supported:
- Shipment creation.
- Shipping labels.
- AWB generation.
- Shipment tracking.
- Courier status webhooks.
- Delivery failure management.

Always distinguish manually updated order statuses from verified courier tracking events.

## 21. INVOICE AND BILL GENERATION

Generate downloadable PDF invoices.

Include configurable:
- Business name.
- Business logo.
- Business address.
- GSTIN, if applicable.
- Unique invoice number.
- Invoice date.
- Order number.
- Customer details.
- Billing and shipping details.
- Product details.
- Quantity.
- Unit price.
- Discounts.
- Shipping charges.
- Applicable tax breakdown.
- Final amount.
- Payment status.

Support HSN and product tax configuration where applicable.

Preserve historical invoice and order data.

Do not fabricate GST registration details or hardcode inaccurate tax rates.

## 22. OFFERS AND COUPONS

Owner must be able to create:
- Percentage discount.
- Fixed amount discount.
- Category discount.
- Product-specific discount.
- First-order coupon.
- Free-shipping coupon.
- Seasonal promotion.
- Minimum order value offer.

Each coupon must support:
- Start and expiry date.
- Usage limit.
- Per-customer usage limit.
- Eligible products and categories.
- Minimum purchase amount.
- Enable or disable.
- Discount cap.
- Coupon combination rules.

Validate every coupon on the backend.

## 23. CUSTOMER MANAGEMENT

Owner must be able to:
- View customer profiles.
- Search by name, email or mobile.
- View order history.
- View customer lifetime purchase value.
- View total orders.
- View last order date.
- View active and inactive customers.
- Add internal customer notes.
- Export permitted customer data.

Never expose customer passwords or raw payment credentials.

## 24. NOTIFICATIONS

Implement customer and owner notifications.

Customer notifications:
- Order confirmation.
- Payment confirmation.
- Order confirmed.
- Packing update.
- Shipment dispatched.
- Out for delivery.
- Order delivered.
- Order cancelled.
- Refund processed.
- Return and exchange updates.
- Account activation.
- Password reset.

Owner notifications:
- New paid order.
- Payment verification issue.
- Low stock.
- Out of stock.
- Return request.
- Cancellation request.
- Delivery failure.
- Refund request.

Support:
- In-app notifications.
- Email.
- Optional SMS.
- Optional WhatsApp Business API.

Use configurable and approved WhatsApp templates where required.

Send notifications through background jobs with retry and duplicate-send prevention.

## 25. RETURNS, REFUNDS AND EXCHANGES

Allow the owner to configure:
- Return eligibility.
- Return window.
- Exchange eligibility.
- Non-returnable products.
- Refund rules.
- Cancellation rules.

Customers must be able to:
- Select an eligible order item.
- Choose a return or exchange reason.
- Upload supporting images.
- Track request status.

Owner must be able to:
- Review requests.
- Approve or reject with reasons.
- Arrange return pickup.
- Inspect returned items.
- Initiate refunds.
- Create exchange shipments.
- Update inventory appropriately.

## 26. CUSTOMER REVIEWS

Implement:
- Star ratings.
- Written reviews.
- Customer image uploads.
- Verified purchase badges.
- Review moderation.
- Rating distribution.

Only verified customers with eligible purchases can leave verified purchase reviews.

Do not generate fake reviews.

## 27. OWNER WEBSITE SETTINGS

Create an owner-configurable settings module for:

- Business information.
- Logo and favicon.
- Contact information.
- Instagram link.
- WhatsApp number.
- Home page banners.
- Featured products.
- Collections.
- Navigation.
- Announcement bar.
- Shipping settings.
- Payment settings.
- Tax configuration.
- Invoice settings.
- Return policies.
- Privacy policy.
- Terms and conditions.
- SEO settings.
- Notification templates.
- Website maintenance mode.

The owner should be able to handle normal business operations without changing source code.

## 28. MOBILE EXPERIENCE AND PWA

Make the customer website feel like a premium mobile shopping application.

Show these five destinations in the mobile bottom navigation on storefront browsing and account pages.
- Home.
- Categories.
- Wishlist.
- Orders.
- Account.

Give each destination a visible text label, active state and accessible current-page indicator. Route Orders and Account through sign-in when required and return shoppers to their requested destination after authentication. Preserve guest access to Track Order. Keep search and the bag in the header.

- Hide bottom navigation during checkout and payment. On product pages, reserve space for the purchase bar above the navigation when both are visible. Account for safe-area insets, the software keyboard and any configured WhatsApp button when positioning controls.
- Keep navigation, dialogs, filters and galleries usable by touch, keyboard and screen readers. Keep focus visible and unobscured, and announce cart updates and validation feedback.
- Support Safari on iOS and Chrome on Android in portrait and landscape. Choose layout breakpoints based on content.
- Provide an installable PWA on supported browsers with a standalone manifest, app icons, theme colours and a start URL. Verify launch and navigation in installed mode.
- Provide an offline fallback for failed navigations that explains the connection issue and offers a retry. Limit service-worker caches to approved static assets and the offline page. Require a connection for current pricing, stock checks and order placement.

The architecture should support a future Android and iOS mobile application using the existing backend APIs.

## 29. DATABASE ARCHITECTURE

Design MongoDB collections including:

- users
- customer_profiles
- addresses
- products
- product_variants
- categories
- collections
- inventory
- inventory_transactions
- inventory_reservations
- carts
- wishlists
- orders
- order_items
- order_status_history
- payments
- payment_webhook_events
- shipping
- invoices
- coupons
- coupon_redemptions
- reviews
- returns
- refunds
- notifications
- banners
- settings
- audit_logs

These are suggested logical entities. Embed appropriate bounded subdocuments where beneficial instead of creating unnecessary collections.

Implement:
- Unique indexes.
- Compound indexes.
- Appropriate search indexes.
- Atomic stock operations.
- Schema validation.
- Creation and modification timestamps.
- Idempotency keys.
- Appropriate soft deletion.
- Immutable historical order snapshots.

Store monetary amounts as integer minor units, not floating-point values.

## 30. API ARCHITECTURE

Create versioned REST APIs under /api/v1.

Required modules:
- Authentication
- Customer profiles
- Address management
- Products
- Product variants
- Categories
- Collections
- Search
- Cart
- Wishlist
- Checkout
- Payments
- Payment webhooks
- Orders
- Order tracking
- Inventory
- Shipping
- Coupons
- Reviews
- Returns
- Refunds
- Notifications
- Analytics
- Invoices
- Website settings

Create automatic API documentation through Swagger/OpenAPI.

Use consistent request validation, response formats, pagination and error handling.

## 31. SECURITY

Implement production-grade security:

- Secure password hashing using Argon2id or bcrypt.
- Short-lived access tokens and secure refresh sessions.
- HttpOnly, Secure cookies where appropriate.
- CSRF protection for cookie-based authentication.
- Strict CORS configuration.
- Rate limiting.
- Input validation.
- XSS prevention.
- NoSQL injection prevention.
- File upload security.
- Secure secret management.
- Webhook signature verification.
- HTTPS configuration.
- Account enumeration protection.
- OTP expiry and attempt limits.
- Resource-level authorization.
- Sensitive log redaction.
- Audit logging.
- Database backup and recovery procedures.

A customer must never be able to access another customer's orders, addresses, invoices or personal information.

## 32. SEO AND PERFORMANCE

Implement:
- Server-rendered product pages.
- SEO-friendly product URLs.
- Dynamic page metadata.
- Product structured data.
- Breadcrumbs.
- XML sitemap.
- Robots.txt.
- Canonical URLs.
- Social sharing previews.
- Optimized images.
- Lazy loading.
- Database query optimization.
- Pagination.
- Appropriate caching.
- Core Web Vitals optimization.

Private pages and owner dashboard routes must not be indexed.

Target mobile field data at the 75th percentile for LCP ≤ 2.5 seconds, INP ≤ 200 ms and CLS ≤ 0.1 once sufficient traffic is available. Before launch, use repeatable mobile lab runs on the home, listing, product and checkout pages to catch slow loads, layout shifts and interaction delays. Load payment and owner analytics scripts on the routes that use them.

## 33. TESTING

Create comprehensive tests using:
- Pytest for backend testing.
- Vitest for frontend unit testing.
- Playwright for end-to-end testing.

Test these critical scenarios:
- Guest checkout.
- Successful payment.
- Failed payment.
- Duplicate payment webhook.
- Automatic account creation.
- Existing mobile account verification.
- First-time password setup.
- Customer login.
- Multiple product image uploads.
- Product variant selection.
- Search and filters.
- Coupon validation.
- Concurrent inventory purchases.
- Overselling prevention.
- Order status updates.
- Customer order history.
- Address editing.
- Cancellation and refunds.
- Owner authorization.
- Customer data isolation.
- Mobile layouts.

### Mobile acceptance checks

- Check layouts with Playwright at 320, 390, 768 and 1440 CSS pixels. Verify there is no page-level horizontal scrolling or overlap, including with long product names, open sheets and enlarged text.
- Complete the phone shopping journey in tests, including category navigation, search, filtering, sorting, URL restoration, gallery navigation, variant selection, cart updates, guest checkout, payment retry and order tracking.
- Verify touch controls, device insets, keyboard behaviour and landscape rotation in iOS Safari and Android Chrome. Use physical devices to check supported payment handoff and installed PWA launch.
- Confirm an owner can update fulfilment, adjust stock and upload or reorder product photos on a phone. Provide touch- and keyboard-accessible buttons as an alternative to dragging photos.
- Check focus, modal dismissal, screen-reader labels and reduced motion. Confirm offline navigation shows the fallback and the service worker excludes account, payment, order and stock data from its caches.

## 34. PROJECT STRUCTURE

Use a maintainable modular monorepo:

soundarya-readymades/
  frontend/
  backend/
  infrastructure/
  tests/
  docs/
  scripts/
  docker-compose.yml
  .env.example
  README.md

Separate API routes, schemas, database repositories, business services, security, configuration and background tasks.

Avoid unnecessary microservices for the initial release.

## 35. DEPLOYMENT AND DOCUMENTATION

Provide:
- Complete source code.
- Docker configuration.
- Local development instructions.
- Environment variable documentation.
- Database initialization scripts.
- Secure owner account creation script.
- Development-only sample data.
- API documentation.
- Production deployment guide.
- Payment gateway configuration guide.
- Image storage configuration guide.
- Backup and recovery instructions.
- Business owner user manual.
- Customer workflow documentation.

Never commit production secrets or API credentials.

External services must have test modes or clearly documented development mocks.

Do not represent mock payments, courier tracking or notifications as live integrations.

## 36. IMPLEMENTATION INSTRUCTIONS

Before coding:
1. Inspect the existing repository.
2. Identify reusable modules if present.
3. Prepare the architecture.
4. Document the database schema.
5. Prepare the API contract.
6. Create the implementation plan.
7. Define acceptance criteria for every module.

Then implement in phases:

Phase 1: Project structure, authentication and database.
Phase 2: Owner product, category and inventory management.
Phase 3: Customer storefront, search and product details.
Phase 4: Cart, guest checkout and online payments.
Phase 5: Automatic customer account creation.
Phase 6: Order management and customer tracking.
Phase 7: Shipping, invoices and notifications.
Phase 8: Returns, coupons, reviews and analytics.
Phase 9: Website customization, PWA and SEO.
Phase 10: Automated testing, security review and deployment.

Review phone layouts and run the relevant mobile acceptance checks as each workflow is implemented. Complete installability and offline behaviour in Phase 9, then verify the full experience across phone, tablet and desktop in Phase 10.

Do not stop after creating the plan.

Implement functioning frontend and backend modules, connect them to the database, test them and fix discovered defects.

Every visible button, filter, form, menu and action must serve its intended function.

Do not create placeholder buttons, fake dashboard counts, incomplete APIs or unfinished pages.

If an external service requires a merchant account, credentials or business verification, build the integration and clearly document what the owner must configure.

The final application must be visually stunning, secure, fast, maintainable, intuitive and capable of supporting real online fashion retail operations.
