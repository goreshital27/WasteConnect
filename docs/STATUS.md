# WasteConnect Project Status Report

Generated from repository inspection on **2026-12-13**.  
Checks executed against commit `0fad6b3` (`main`, clean working tree): `pytest` (**28 passed, 0 failed**) and `ruff check .` (**All checks passed**). Live Neon DB execution (`scripts/init_db.py`, `scripts/seed.py`) and live browser rendering were not executed during this audit; items inspected only in source are marked *"exists in code, not verified"*.

---

## A. SUMMARY

WasteConnect is a Pune-focused recyclable-waste marketplace (FastAPI + SQLAlchemy 2.0 + Neon PostgreSQL + plain HTML/Tailwind CDN/vanilla JS SPA in `backend/app/static`).  
The core trading loop (register/login, dry & wet listings with expiry, offers, accept/reject, order state machine with collection/delivery scale weights and variance, rate card, impact stats, buyer requirements, SQL matching, notifications, and order transit tracking) is implemented in backend and SPA code.  
Overall completion is **~65% for a competition-ready MVP** (**~85% of the simplified demo scope**, **~45% of the full `README.md` vision**).  
All 28 API/config tests (SQLite in-memory) and `ruff` checks pass, while `accounts`, `admin`, `audit`, `email`/`storage` integrations, Alembic migrations, pickup OTP, disputes, payments, and i18n remain unbuilt stubs or unstarted.  
Critical gaps before a live demo include missing backend role enforcement for wet-waste processors, `tracking.js` styling/broken FontAwesome icons after the UI restyle, a stale `README.md`, hardcoded initial home rates, and no live browser verification of the UI.

---

## B. FEATURE TABLE

| Feature | Status | Evidence (file or endpoint) | Tests? | In frontend? |
|---|---|---|---|---|
| register/login/JWT | Done | `backend/app/modules/auth/`, `POST /auth/register`, `POST /auth/login`, `GET /me` | Yes (`test_auth.py`: 5) | Yes (modals + demo switcher; exists in code, not verified in browser) |
| roles | Partial | `users.role` (`individual`, `reseller`, `aggregator`, `recycler`, `processor`, `business`) in `auth/models.py` | Partial (registration tested; no role-gating tests) | Yes (register select + demo switcher + header chip) |
| categories | Done | `backend/app/modules/catalog/`, `GET /categories` | Yes (`test_listings_offers.py`) | Yes (filter, create listing, create requirement dropdowns) |
| listings and filters | Done | `backend/app/modules/listings/`, `POST /listings`, `GET /listings`, `GET /listings/mine`, `GET /listings/{id}`, `POST /listings/{id}/cancel` | Yes (`test_listings_offers.py`) | Partial (browse, create, cancel in UI; `GET /listings/{id}` detail view unused) |
| offers | Done | `backend/app/modules/offers/`, `POST /listings/{id}/offers`, `GET /offers/received`, `GET /offers/sent` | Yes (`test_listings_offers.py`) | Yes (`offerModal`, My Listings & Offers tab) |
| accept/reject | Done | `POST /offers/{id}/accept`, `POST /offers/{id}/reject` in `offers/router.py`, `offers/service.py` | Yes (`test_listings_offers.py`, `test_e2e_flow.py`) | Yes (My Listings & Offers tab) |
| orders and state machine | Done | `backend/app/modules/orders/`, `GET /orders`, `GET /orders/{id}`, `POST /orders/{id}/transition` | Yes (`test_orders.py`: 3, `test_e2e_flow.py`: 1) | Yes (Orders & Weighing tab stepper + transition buttons) |
| order_status_history | Done | `OrderStatusHistory` in `orders/models.py`, populated in `offers/service.py` & `orders/service.py` | Yes (`test_orders.py`, `test_e2e_flow.py`) | No (returned by API, not rendered in UI) |
| weight records and difference | Done | `WeightRecord` in `orders/models.py`, `POST /orders/{id}/weights`, `enrich_order_dict` | Yes (`test_orders.py`, `test_e2e_flow.py`) | Yes (`weightModal` + weighing slip in Orders tab) |
| rate card | Partial | `backend/app/modules/stats/service.py`, `GET /stats/rate-card` | Yes (`test_stats.py`: 1, shallow check) | Partial (Rate Board tab works; home `#quickRateStrip` is hardcoded until Rate Board tab is opened) |
| impact stats | Done | `backend/app/modules/stats/service.py`, `GET /stats/impact` | Yes (`test_stats.py`: 1, shallow check) | Yes (Rate Board & Impact tab) |
| wet-waste stream | Partial | `stream`, `allows_zero_or_negative_price` in `catalog/models.py`, `listings/service.py` | Yes (`test_wet_and_matching.py`) | Yes (Stream filter + wet disposal note) |
| listing expiry | Partial | `expires_at` in `listings/models.py`, checked in `offers/service.py` | Yes (`test_wet_and_matching.py`) | Yes (`Expired` chip + disabled offer button) |
| buyer requirements | Done | `backend/app/modules/requirements/`, `POST /requirements`, `GET /requirements`, `GET /requirements/mine`, `POST /requirements/{id}/close` | Yes (`test_wet_and_matching.py`) | Partial (Buyer Demands tab; UI lacks API filter controls) |
| matching | Partial | `backend/app/modules/matching/service.py` (plain SQL on `category_id` + `pincode` only; ignores price/qty) | Yes (`test_wet_and_matching.py`) | Yes (triggers notifications + `"X Matches"` chip on listings) |
| notifications | Done | `backend/app/modules/notifications/`, `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all` | Yes (`test_wet_and_matching.py`) | Yes (bell badge + dropdown in header; exists in code, not verified in browser) |
| live tracking (simulated and real GPS) | Partial | `backend/app/modules/tracking/`, `backend/app/static/tracking.js` | Yes (`test_tracking.py`: 3 API tests; UI not verified) | Partial (`tracking.js` exists in code, not verified; uses stale Tailwind/FontAwesome markup) |
| seed data | Partial | `scripts/seed.py` (12 categories, 14 users, 30 listings, 5 orders, 5 requirements) | No (not executed in this audit) | N/A (`Demo Accounts` dropdown in `index.html`) |
| admin verification | Not started | `backend/app/modules/admin/__init__.py` (empty stub) | No | No |
| admin dashboard | Not started | `backend/app/modules/admin/__init__.py` (empty stub) | No | No |
| pickup OTP | Not started | Mentioned in `README.md` only | No | No |
| ratings | Not started | Listed out of scope in `README.md` | No | No |
| weight dispute flag | Not started | Listed out of scope in `README.md` | No | No |
| Hindi/Marathi | Not started | Open question in `README.md`; UI is English-only | No | No |
| payments | Not started | Listed out of scope in `README.md` | No | No |
| accounts and account_members | Not started | `backend/app/modules/accounts/__init__.py` (empty stub) | No | No |
| Alembic migrations | Not started | `backend/alembic/env.py` exists, `backend/alembic/versions/` has only `.gitkeep` | No | N/A |
| README | Partial | `README.md` (194 lines; documents pre-build plan, outdated vs actual code) | No | N/A |
| demo script | Not started | No walkthrough/demo script in `docs/` or `README.md` | No | N/A |
| Future work section | Not started | Absent from `README.md` and `docs/` | No | N/A |

---

## C. ENDPOINTS

| Method | Path | Permission / Auth Check | Source |
|---|---|---|---|
| `GET` | `/` | Public (serves `index.html`) | `backend/app/main.py` |
| `GET` | `/health` | Public | `backend/app/main.py` |
| `GET` | `/health/db` | Public | `backend/app/main.py` |
| `POST` | `/auth/register` | Public | `backend/app/modules/auth/router.py` |
| `POST` | `/auth/login` | Public | `backend/app/modules/auth/router.py` |
| `GET` | `/me` | Authenticated user (`get_current_user`) | `backend/app/modules/auth/router.py` |
| `GET` | `/categories` | Public (optional `stream` query filter) | `backend/app/modules/catalog/router.py` |
| `POST` | `/listings` | Authenticated user (`get_current_user`; any role) | `backend/app/modules/listings/router.py` |
| `GET` | `/listings` | Public (filters: `category_id`, `category`, `stream`, `pincode`, `min_quantity`, `status_filter`) | `backend/app/modules/listings/router.py` |
| `GET` | `/listings/mine` | Authenticated user (scoped to `seller_id == current_user.id`) | `backend/app/modules/listings/router.py` |
| `GET` | `/listings/{listing_id}` | Public | `backend/app/modules/listings/router.py` |
| `POST` | `/listings/{listing_id}/cancel` | Authenticated + owner (`listing.seller_id == current_user.id`) | `backend/app/modules/listings/router.py` |
| `POST` | `/listings/{listing_id}/offers` | Authenticated + non-seller (`listing.seller_id != current_user.id`; **no role check**) | `backend/app/modules/offers/router.py` |
| `GET` | `/offers/received` | Authenticated user (offers on own listings) | `backend/app/modules/offers/router.py` |
| `GET` | `/offers/sent` | Authenticated user (own offers) | `backend/app/modules/offers/router.py` |
| `POST` | `/offers/{offer_id}/accept` | Authenticated + listing seller (`offer.listing.seller_id == current_user.id`) | `backend/app/modules/offers/router.py` |
| `POST` | `/offers/{offer_id}/reject` | Authenticated + listing seller (`offer.listing.seller_id == current_user.id`) | `backend/app/modules/offers/router.py` |
| `GET` | `/orders` | Authenticated user (orders where `seller_id` or `buyer_id == current_user.id`) | `backend/app/modules/orders/router.py` |
| `GET` | `/orders/{order_id}` | Authenticated + order party (`seller_id` or `buyer_id == current_user.id`) | `backend/app/modules/orders/router.py` |
| `POST` | `/orders/{order_id}/weights` | Authenticated + order party (`seller_id` **or** `buyer_id == current_user.id`) | `backend/app/modules/orders/router.py` |
| `POST` | `/orders/{order_id}/transition` | Authenticated + order buyer only (`order.buyer_id == current_user.id`) | `backend/app/modules/orders/router.py` |
| `GET` | `/notifications` | Authenticated user (own notifications) | `backend/app/modules/notifications/router.py` |
| `POST` | `/notifications/{notification_id}/read` | Authenticated + owner (`notif.user_id == current_user.id`) | `backend/app/modules/notifications/router.py` |
| `POST` | `/notifications/read-all` | Authenticated user (own unread notifications) | `backend/app/modules/notifications/router.py` |
| `POST` | `/requirements` | Authenticated user (`get_current_user`; any role) | `backend/app/modules/requirements/router.py` |
| `GET` | `/requirements/mine` | Authenticated user (own requirements) | `backend/app/modules/requirements/router.py` |
| `GET` | `/requirements` | Public (filters: `category_id`, `category`, `pincode`) | `backend/app/modules/requirements/router.py` |
| `POST` | `/requirements/{requirement_id}/close` | Authenticated + creator (`req.buyer_id == current_user.id`) | `backend/app/modules/requirements/router.py` |
| `GET` | `/stats/rate-card` | Public | `backend/app/modules/stats/router.py` |
| `GET` | `/stats/impact` | Public | `backend/app/modules/stats/router.py` |
| `POST` | `/tracking/orders/{order_id}/position` (and alias `/orders/{order_id}/tracking`) | Authenticated + order buyer (`order.buyer_id == current_user.id`) + `status == 'collected'` | `backend/app/modules/tracking/router.py` |
| `GET` | `/tracking/orders/{order_id}/position` (and alias `/orders/{order_id}/tracking`) | Authenticated + order seller (`order.seller_id == current_user.id`) + `status == 'collected'` | `backend/app/modules/tracking/router.py` |

---

## D. DATABASE TABLES

All 10 tables are created via SQLAlchemy `Base.metadata.create_all` in `scripts/init_db.py`:

1. **`users`** (`backend/app/modules/auth/models.py`): `id` (UUID PK), `name`, `email` (unique, indexed), `phone`, `password_hash`, `role` (`CHECK IN ('individual', 'reseller', 'aggregator', 'recycler', 'processor', 'business')`), `area`, `pincode`, `created_at`, `updated_at`.
2. **`waste_categories`** (`backend/app/modules/catalog/models.py`): `id` (UUID PK), `code` (unique, indexed), `name`, `unit` (default `kg`), `stream` (`CHECK IN ('dry', 'wet')`), `allows_zero_or_negative_price` (bool), `expiry_hours` (int, nullable), `is_active` (bool), `created_at`, `updated_at`.
3. **`listings`** (`backend/app/modules/listings/models.py`): `id` (UUID PK), `seller_id` (FK `users.id`), `category_id` (FK `waste_categories.id`), `title`, `quantity_kg` (`Numeric(12, 3)`), `price_per_kg` (`Numeric(12, 2)`), `is_negotiable` (bool), `area`, `pincode` (indexed), `status` (`CHECK IN ('open', 'sold', 'cancelled')`), `expires_at` (DateTime tz, nullable), `created_at`, `updated_at`.
4. **`offers`** (`backend/app/modules/offers/models.py`): `id` (UUID PK), `listing_id` (FK `listings.id`), `buyer_id` (FK `users.id`), `quantity_kg` (`Numeric(12, 3)`), `price_per_kg` (`Numeric(12, 2)`), `status` (`CHECK IN ('pending', 'accepted', 'rejected')`), `created_at`, `updated_at`.
5. **`orders`** (`backend/app/modules/orders/models.py`): `id` (UUID PK), `offer_id` (FK `offers.id`, unique), `seller_id` (FK `users.id`), `buyer_id` (FK `users.id`), `status` (`CHECK IN ('confirmed', 'collected', 'delivered', 'completed', 'cancelled')`), `created_at`, `updated_at`.
6. **`order_status_history`** (`backend/app/modules/orders/models.py`): `id` (UUID PK), `order_id` (FK `orders.id`), `from_status` (nullable), `to_status`, `changed_by_id` (FK `users.id`), `created_at` (no `updated_at`).
7. **`weight_records`** (`backend/app/modules/orders/models.py`): `id` (UUID PK), `order_id` (FK `orders.id`), `stage` (`CHECK IN ('collection', 'delivery')`), `weight_kg` (`Numeric(12, 3)`), `created_at`, `updated_at`, `UNIQUE(order_id, stage)`.
8. **`requirements`** (`backend/app/modules/requirements/models.py`): `id` (UUID PK), `buyer_id` (FK `users.id`), `category_id` (FK `waste_categories.id`), `quantity_kg` (`Numeric(12, 3)`), `max_price_per_kg` (`Numeric(12, 2)`), `pincode` (indexed), `status` (`CHECK IN ('open', 'closed')`), `created_at`, `updated_at`.
9. **`notifications`** (`backend/app/modules/notifications/models.py`): `id` (UUID PK), `user_id` (FK `users.id`), `message`, `read_at` (DateTime tz, nullable), `created_at` (no `updated_at`).
10. **`tracking_positions`** (`backend/app/modules/tracking/models.py`): `id` (UUID PK), `order_id` (FK `orders.id`, unique), `lat` (`Numeric(9, 6)`), `lng` (`Numeric(9, 6)`), `updated_at` (no `created_at`).

---

## E. FRONTEND PAGES

Single-page application (`backend/app/static/index.html`, `styles.css`, `app.js`, `tracking.js`) using Tailwind CDN + Fraunces/Instrument Sans/JetBrains Mono:

- **Global Header & Auth Modals**: Login modal, Register modal (with 6 roles), Demo Accounts quick-switcher (6 preset Pune accounts), Notification Bell dropdown (unread count, click to mark read, mark all read), user role status chip, and Logout.
- **Mobile Bottom Nav (<768px)**: Fixed 6-button bar (`Market`, `Sell`, `Listings`, `Demands`, `Orders`, `Rates`).
- **1. Marketplace (`#section-browse`)**: Left-aligned headline, `#quickRateStrip` preview, filters (`Stream`, `Category`, `Pune Locality/Pincode`, `Min Quantity`, `Reset`), ledger cards with match count chip, wet-waste processor disclaimer, `Expired` status, and `Make an offer` modal (`#offerModal`).
- **2. Post a Listing (`#section-create`)**: Create listing form (title, category, kg, price/kg including 0/negative for wet waste, negotiable checkbox, pre-filled area & pincode).
- **3. My Listings & Offers (`#section-myListings`)**: Displays `Lots Posted by Me` (with `Cancel listing`), `Offers Received from Buyers` (with `Accept & create order` / `Reject`), and `Offers Sent by Me`.
- **4. Buyer Demands (`#section-requirements`)**: `Post Procurement Requirement` form, `My Posted Demands` (with `Close requirement`), and `Open Procurement Board` (all open Pune buyer demands).
- **5. Orders & Weighing (`#section-myOrders`)**: Order cards with 4-stage stepper, buyer/seller contact summary, Dharamkanta weighing slip (collection weight, delivery weight, stage difference), `#weightModal` entry, stage transition buttons (`Mark as Collected`, `Mark as Delivered`, `Complete order`, `Cancel order`), and `#tracking-panel` (Leaflet + OpenStreetMap UI in `tracking.js` with order selector, Wakad-to-Baner 15-point demo route, real browser `navigator.geolocation` sharing, and 5s seller polling).
- **6. Rate Board & Impact (`#section-rateCard`)**: Mandi Rate Board table (min/avg/max ₹/kg, open lot count, total kg) and Pune Verified Landfill Diversion stats (total kg, completed trades, avoided CO2 kg, category breakdown).

**Backend features with no UI:**
- `GET /listings/{listing_id}`: No standalone Listing Detail page/modal (offers open directly from marketplace rows).
- `Order.status_history`: API returns full transition audit trail (`from_status`, `to_status`, `changed_by_id`, `created_at`), but UI never displays the timestamped history log.
- `GET /requirements` filters (`category_id`, `category`, `pincode`): Supported by API, no filter inputs on the Buyer Demands tab.
- `GET /categories?stream=...` and `GET /listings?status_filter=...`: Stream filter on `/categories` and non-open `status_filter` values (`sold`, `cancelled`) have no UI controls.
- `GET /health` and `GET /health/db`: No UI status indicator.
- Desktop tab counter badges `#offersBadge` and `#ordersBadge` exist in `index.html` (`hidden`), but `app.js` never populates or reveals them.

---

## F. TESTS

Command run: `.venv\Scripts\pytest` -> **28 passed, 0 failed** (7.35s, SQLite in-memory).  
Command run: `.venv\Scripts\ruff check .` -> **All checks passed!**

| Test File | Count | What It Covers |
|---|---|---|
| `backend/tests/test_auth.py` | 5 | Register success, duplicate email `409`, login + `/me`, wrong password `401`, unauthorized `/me` `401` |
| `backend/tests/test_config.py` | 3 | Settings load, missing env var failure, secret values never leaked in errors |
| `backend/tests/test_e2e_flow.py` | 1 | Full demo lifecycle (register -> listing -> offer -> accept -> weights -> collected -> delivered -> completed + weight diff + 4 history entries) |
| `backend/tests/test_frontend.py` | 2 | `GET /` serves HTML (`WasteConnect`), `GET /static/app.js` returns 200 (does not test `styles.css` or `tracking.js`) |
| `backend/tests/test_health.py` | 3 | `GET /health`, `GET /health/db` up (`200`) and down (`503` with no leaked error string) |
| `backend/tests/test_listings_offers.py` | 4 | `GET /categories`, create & filter listings, self-offer blocked, accept offer permissions (`403` stranger) + auto-reject competing offer + listing marked `sold` |
| `backend/tests/test_orders.py` | 3 | Order happy path + weight diff, seller blocked from transitions (`403`), weight required before `collected`/`delivered`, invalid transition blocked, cancel while `confirmed` |
| `backend/tests/test_stats.py` | 1 | Smoke check for `GET /stats/rate-card` and `GET /stats/impact` keys (`200` only; does not assert math or `delivered`/`completed` filtering) |
| `backend/tests/test_tracking.py` | 3 | Buyer post / seller read / upsert single row, stranger & seller POST `403`, rejected when order not `collected` (`400`) |
| `backend/tests/test_wet_and_matching.py` | 3 | Dry positive price vs wet zero/negative price rule, expired listing rejects offers (`LISTING_EXPIRED`), requirement-listing SQL matching + notification read |

---

## G. PROBLEMS FOUND

1. **Broken/Unstyled Tracking UI (`backend/app/static/tracking.js`):** `index.html` was restyled without FontAwesome CSS and switched to `#F6F2E9` paper styles, while `tracking.js` was untouched and still uses Tailwind `slate`/`emerald`/`rounded-2xl` classes and `<i class="fa-solid ...">` icons (which render invisible/blank in the browser). `tracking.js` also does not reset `cachedOrders` on modal `handleLogin()` or `logout()`.
2. **Permission Gaps (Role & Ownership):**
   - **Wet waste processor rule is UI-only:** Any user (including `individual` or `reseller`) can make an offer on a wet-waste listing via `POST /listings/{id}/offers`; the rule *"Wet waste is handled by authorised processors only"* is not enforced in `OfferService.create_offer`.
   - **Weight entry allows both seller and buyer (`orders/service.py:56`):** `OrderService.record_weight` checks `get_order_by_id` (allows both `seller_id` and `buyer_id`) and overwrites any existing weight for that stage (`existing.weight_kg = req.weight_kg`) rather than restricting or tracking who entered/modified the weight.
   - **No role restrictions on `create_listing` or `create_requirement`:** Any role can sell or post procurement demands.
   - **No negative-price guard on dry requirements (`requirements/schemas.py:12`):** `RequirementCreateRequest` accepts `max_price_per_kg >= -10000.00` even for dry waste categories.
3. **Rate Card & Listing Expiry Bugs (`stats/service.py:29`, `listings/service.py:100`):**
   - `StatsService.get_rate_card` counts all `Listing.status == "open"` rows without excluding expired listings (`expires_at <= now`).
   - `ListingService.get_listings` returns expired listings in `GET /listings` by default (including the seeded expired lot), and passing `status_filter=""` returns `sold` and `cancelled` listings too.
   - On initial home page load (`initApp()` in `app.js`), `#quickRateStrip` shows hardcoded rates from `index.html` instead of fetching `/stats/rate-card` (it only updates after visiting the Rate Board tab).
4. **Seed Script Foreign-Key Bug (`scripts/seed.py:37-46`):** `seed.py` deletes from `Order` without first deleting from `TrackingPosition` (`tracking_positions.order_id` references `orders.id`). Re-running `seed.py` after any tracking position has been recorded will fail with a foreign-key constraint error.
5. **`AGENTS.md` Mismatches:**
   - **Modular boundaries violated:** `listings/service.py`, `offers/service.py`, `requirements/service.py`, `stats/service.py`, and `matching/service.py` directly query, join, or insert into other modules' tables instead of calling public module service APIs.
   - **Permissions placement:** Only `get_current_user` lives in `app/core/permissions/`; ownership and role checks live inside service methods rather than FastAPI permission dependencies.
   - **Float used for money/weight (`matching/service.py:43-44, 98`):** Casts `quantity_kg` and `price_per_kg` to `float(...)` when formatting notification text (all DB columns correctly use `Numeric(12, 2)` / `Numeric(12, 3)`).
   - **Missing `TimestampMixin` fields:** `notifications` has no `updated_at` (despite mutating `read_at`), and `tracking_positions` has no `created_at`.
   - **API error detail strings:** Errors return English text inside `detail` alongside `code` (consistent format, though `app.js` ignores `code` and prints `detail`).
6. **Half-Wired / Unfinished Areas & Technical Debt:**
   - Empty stub packages (`accounts`, `admin`, `audit`, `integrations/email`, `integrations/storage`), `backend/alembic/versions/` empty, and `#offersBadge`/`#ordersBadge` in `index.html` never updated in `app.js`.
   - `MatchingService` matches only by `category_id` and `pincode` (ignores `max_price_per_kg` and `quantity_kg`).
   - Duplicate `loadNotifications()` call during startup (`initApp()` calls `updateAuthUI()` which calls `loadNotifications()`, then `initApp()` calls it again).
   - `tracking/router.py` exposes dual route aliases (`/tracking/orders/{id}/position` and `/orders/{id}/tracking`).
   - **Secrets / TODOs:** No `TODO`/`FIXME`/`XXX`/`HACK` comments and no leaked real secrets in tracked files (`DEMO_PASSWORD = "Password123!"` is hardcoded intentionally in `scripts/seed.py` and `index.html` login placeholder).

---

## H. REMAINING TASKS

1. **Enforce wet-waste `processor` role on offers & exclude expired listings from Rate Card** — *Size: Small* — Prevents broken demo logic where anyone can buy wet waste or expired lots skew live mandi rates.
2. **Restyle `backend/app/static/tracking.js` & fix live home `#quickRateStrip` fetch** — *Size: Small* — Fixes missing FontAwesome icons in the tracking panel, unifies the paper aesthetic, and ensures the home page rate board shows real DB rates on first load.
3. **Fix `scripts/seed.py` `TrackingPosition` deletion & test `init_db.py`/`seed.py` + live browser UI end-to-end** — *Size: Small* — Guarantees reliable one-command demo resets and confirms zero JS console errors or broken mobile/desktop flows before presenting.
4. **Update `README.md` & write a 3-minute Competition Demo Script (`docs/DEMO.md`) with a Future Work section** — *Size: Small* — Aligns documentation with reality and gives judges/teammates an error-proof walkthrough script.
5. **Add `OrderStatusHistory` timeline in Orders UI & `GET /listings/{id}` detail modal** — *Size: Small* — Surfacing the immutable audit trail and full listing view showcases traceability and transparency to judges.
6. **Restrict `POST /orders/{id}/weights` + add weight-dispute / mismatch flag** — *Size: Medium* — Stops buyers/sellers from silently overwriting each other's weights and directly addresses India's #1 household/kabadiwala rigged-scale complaint.
7. **Add Pickup OTP verification (4-digit code shown to seller, verified by buyer on `collected`)** — *Size: Medium* — High-impact trust & safety feature highlighted in `README.md` for doorstep pickups.
8. **Basic Admin verification & dashboard (`admin` role, user verification badge, oversight stats)** — *Size: Medium* — Addresses regulatory compliance (authorized wet-waste processors, verified kabadiwalas).
9. **Hindi & Marathi localization toggle in frontend** — *Size: Medium* — Crucial for real-world adoption by Pune households and kabadiwalas.
10. **Generate initial Alembic migration + flesh out `accounts`, `audit`, ratings, and UPI payments** — *Size: Large* — Needed for post-competition pilot and multi-user business/society accounts (`Future work`).

---

## I. HOW TO RUN

### 1. Environment Setup (Windows PowerShell)
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements-dev.txt
Copy-Item .env.example .env
# Edit .env with your Neon DATABASE_URL, DIRECT_DATABASE_URL, SECRET_KEY, and ENVIRONMENT=development
```

### 2. Initialize Tables & Seed Demo Data
*(Note: `init_db.py` drops and recreates all tables via SQLAlchemy `create_all`.)*
```powershell
python scripts/init_db.py
python scripts/seed.py
```

### 3. Start the Application Server
From the repository root:
```powershell
cd backend
..\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```
Open in browser: `http://127.0.0.1:8000` (API docs at `http://127.0.0.1:8000/docs`).

### 4. Run Tests & Linter
From the repository root:
```powershell
.\.venv\Scripts\pytest
.\.venv\Scripts\ruff check .
```

### 5. Demo Logins (from `scripts/seed.py`)
**Password for all demo accounts:** `Password123!`

| Role | Name | Email | Pune Area (Pincode) |
|---|---|---|---|
| `individual` | Aarav Sharma | `aarav.sharma@example.com` | Wakad (`411057`) |
| `individual` | Priya Patil | `priya.patil@example.com` | Baner (`411045`) |
| `individual` | Rohit Deshmukh | `rohit.d@example.com` | Hinjawadi (`411057`) |
| `individual` | Ananya Kulkarni | `ananya.k@example.com` | Kharadi (`411014`) |
| `individual` | Vikram Joshi | `vikram.j@example.com` | Hadapsar (`411028`) |
| `reseller` | Sunil Scrap Traders | `sunil.scrap@example.com` | Wakad (`411057`) |
| `reseller` | Maharashtra Eco | `maha.eco@example.com` | Baner (`411045`) |
| `reseller` | Pimpri Scrap Mart | `pimpri.scrap@example.com` | Pimpri (`411018`) |
| `aggregator` | Pune Aggregators | `pune.agg@example.com` | Hadapsar (`411028`) |
| `recycler` | Sahyadri Recyclers | `sahyadri.rec@example.com` | Pimpri (`411018`) |
| `processor` | Pune Biogas Energy | `pune.biogas@example.com` | Hadapsar (`411028`) |
| `processor` | EcoCompost Pune Ltd | `ecocompost.pune@example.com` | Baner (`411045`) |
| `business` | Hotel Marigold Baner | `marigold.hotel@example.com` | Baner (`411045`) |
| `business` | Amanora Town Society | `amanora.society@example.com` | Hadapsar (`411028`) |
