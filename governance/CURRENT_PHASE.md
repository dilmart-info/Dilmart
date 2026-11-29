# CURRENT PHASE

## Active V2 governance status (2026-11-26)

- PRs #51–54 merged; Phase 0.2 and 0.2a accepted with notes. ED-01–06 remain open.
- PRs #55–63 merged; Phase 0.3A–I architecture/design packages recorded. Phase 0.3J roadmap, decision register and G0 gate become effective on reviewed merge of this governance update.
- Owner approved Phase 0.3J roadmap direction. **Next permitted scope: pre-G0 readiness planning and individually explicitly authorized evidence tasks only**, as defined in [G0 approval gate](../docs/dilmart-2.0/17_G0_APPROVAL_GATE.md). No evidence execution, hosted metadata access, staging provisioning, device changes or remediation implicitly authorized by this merge.
- G0 OPEN / BLOCKED. V2-01–08 implementation NOT authorized. No DDL, remote provisioning, production config changes, live smoke, deployment or feature activation without separate explicit authorization and applicable gates.
- Read [master spec](../docs/dilmart-2.0/00_MASTER_SPEC.md), [database proof](../docs/dilmart-2.0/05_PHASE_0_2A_DATABASE_PROOF_REPORT.md), [system architecture](../docs/dilmart-2.0/06_SYSTEM_ARCHITECTURE.md), [unified contracts](../docs/dilmart-2.0/13_DATABASE_API_CONTRACTS.md), [security/QA](../docs/dilmart-2.0/14_SECURITY_STAGING_QA.md), [roadmap](../docs/dilmart-2.0/15_IMPLEMENTATION_ROADMAP.md), [decision register](../docs/dilmart-2.0/16_ARCHITECTURE_DECISION_REGISTER.md) and [G0 gate](../docs/dilmart-2.0/17_G0_APPROVAL_GATE.md).
- Preserve legacy behavior and existing safety rules. Structural schema comparison, clean full DB suite, physical contracts, finance risk proof, staging and required D01–D13 decisions remain outstanding. Design documentation completion is not physical freeze or runtime acceptance.

## Status (historical legacy closure)

```text
PHASE_3M_MERGED
PR_33_CLOSED
PR_33_SOURCE_HEAD_900C4D4
PR_33_MERGE_SHA_1824037
MAIN_CI_PASS
NATIVE_CI_PASS
NETLIFY_GATE_PASS
NETLIFY_PUBLISH_SKIPPED
RENDER_DEPLOYMENT_STATE_UNVERIFIED
NO_DB_MIGRATION
NO_LIVE_DB_MUTATION
READY_FOR_NEXT_DEVELOPMENT_PHASE
```

---

## Active Implementation Phase

None for runtime implementation. Only the design/documentation scope above may proceed after its authorization condition is met.

## DRIVER-UI-01 mock preview exception — 2026-11-28

The owner authorized one isolated, synthetic Driver UI preview (`DRIVER-UI-01`) on `prototype/driver-ui-01-foundation`. Allowed work is a separate preview package, its tests, and this scope note. It is not the H2 production package in `docs/dilmart-2.0/driver-ux/CURSOR_IMPLEMENTATION_PLAN.md`.

## DRIVER development application exception — 2026-11-28

The owner reviewed that preview and authorized one isolated Driver development application on the same branch: all 54 reference frames, synthetic local behavior, local tests, and an Android debug APK identified as `com.dilmart.driver.dev`.

Capacitor packages already present in this repository are the packaging candidate for that debug APK. This use is not a D09 decision. SQLCipher is not implemented. The application is not part of the customer build, uses no production endpoint, and is not release-signed.

This authorization does not close G0, ED-01, D09, or UX-09. It does not authorize production backend integration, production authentication, real financial transactions, hosted database access, remote migrations, store publishing, or deployment. H1–H8 and V2-01 remain unauthorized.

## DRIVER-02 isolated native development exception — 2026-11-28

The owner authorized one further isolated increment of `com.dilmart.driver.dev` on `prototype/driver-ui-01-foundation`. Device work is limited to the already identified Samsung development phone and to synthetic fixtures.

Allowed on that development application:

- Camera permission and bundled ML Kit barcode scanning for synthetic parcel codes. The Play Services scanner-module download is not the scan path.
- One-shot foreground location and an in-app route card. No background location service. Coordinates are not sent to a production or third-party service.
- The repository’s existing `@aparajita/capacitor-secure-storage` for one development actor key.
- A development-only SQLCipher 4.20.0 store with a non-exportable Android Keystore key, for synthetic tasks and local recovery. This reuses the previously tested library and key-wrapping pattern. It is not the R6 spike harness, not a D09 acceptance, and not a production operation repository.
- Device connectivity, a local synthetic queue, and a development-only local sync marker. Offline financial and custody finalization stays blocked.
- Local notifications only. No push credentials.

Dependencies are added only inside `prototypes/driver-app`: `@capacitor-mlkit/barcode-scanning` 8.2.2, `@capacitor/geolocation` 8.x, `@capacitor/local-notifications` 8.x, plus Capacitor packages and secure storage already present in the repository. Gradle adds `net.zetetic:sqlcipher-android` 4.20.0.

This authorization does not close G0, ED-01, D09, or UX-09. It does not authorize production backend integration, production authentication, real financial transactions, hosted database access, remote migrations, store publishing, or deployment. H1–H8 and V2-01 remain unauthorized.

## DRIVER-03 local development task API exception — 2026-11-29

The owner authorized one further isolated increment: a development-only task API for `com.dilmart.driver.dev` on `prototype/driver-ui-01-foundation`.

The service is an in-memory Node process bound to `127.0.0.1` only. The Samsung development phone reaches it through USB `adb reverse` to that loopback port. It uses synthetic fixtures. It is not a hosted database, not a Supabase project, and not the proposed `/driver/v2` production contract. Its DTOs are provisional and development-only.

Allowed:

- Synthetic session, role, capabilities, shift, task list, task detail, offer status, allowed task updates, and authoritative sync responses.
- Development error, timeout, duplicate, and stale-version responses.
- The Driver app may call only `http://127.0.0.1:8787`. Mock mode remains for browser UI demonstration.
- Pickup-role responses omit customer address, contact, and COD. The server enforces that omission.
- Offline queue and restart recovery for allowed non-financial operations. Remittance, COD settlement, and custody finalization stay rejected.
- Cleartext is permitted only for that loopback address in the debug application.
- A synthetic barcode fixture for camera checks. No background location and no push credentials.

This authorization does not close G0, ED-01, D09, or UX-09. It does not authorize production Driver implementation, production authentication, production API integration, hosted database access, remote provisioning, migrations, store publishing, or deployment. H1–H8 and V2-01 remain unauthorized.

## DRIVER-04 synthetic logistics simulation exception — 2026-11-29

The owner authorized one further isolated increment of `com.dilmart.driver.dev` and `dilmart-driver-dev-api/1` on `prototype/driver-ui-01-foundation`: a complete synthetic logistics cycle on the loopback development service.

Allowed:

- Replace the volatile process memory with one local JSON file under `prototypes/driver-app/dev-server/data/`. The file is development storage for synthetic sessions, shifts, assignments, parcel states, dispatch decisions, idempotency records, operation results, and event history. It is not a database server and it is not hosted Supabase.
- Synthetic transitions for shift, dispatch offer, assignment, merchant arrival, scan, partial and damaged pickup, hub handover, outbound assignment, customer arrival, synthetic OTP, simulated proof, failed delivery, and return handover.
- A segregated simulation ledger for expected collection, simulated collection, pending evidence, simulated custody, discrepancy, simulated remittance, simulated receipt, and earnings projection. Its outcomes are `simulated`. They do not call a payment, settlement, or remittance service and they do not change a business balance.
- Dispatcher decisions only through the development control `X-Dev-Dispatch`. A pending acceptance does not assign the task.

Still rejected on this service: real `remit`, `cod`, `custody`, and `delivered` commands. Pickup responses still omit customer address, contact, and COD. The service stays bound to `127.0.0.1`. Contracts remain development-only and are not `/driver/v2`.

This authorization does not close G0, ED-01, D09, or UX-09. It does not authorize production Driver implementation, production authentication, production API integration, hosted database access, remote provisioning, migrations, store publishing, or deployment. H1–H8 and V2-01 remain unauthorized.

## DRIVER-05 development application completion exception — 2026-11-29

The owner authorized one further isolated increment of `com.dilmart.driver.dev` on `prototype/driver-ui-01-foundation`: make the existing synthetic application coherent for owner testing. This does not create a second product and does not replace `dilmart-driver-dev-api/1` with a production API.

Allowed:

- Derive visible task, parcel, sync, and simulation figures from the development server or local state. Unavailable values stay unknown. Pickup actors still do not see a cash metric. Unknown custody is not displayed as zero.
- Connect the remaining driver actions in the existing development flow to that same loopback API. Real `remit`, `cod`, `custody`, and `delivered` stay rejected. Financial testing stays on the simulation ledger.
- A development location override is labeled as an override. It is not stored or displayed as a device GPS fix. No background location.
- Remove the artificial in-app clock. Do not replace the launcher icon unless an approved Driver asset already exists.
- Debug versionName `1.4` and versionCode `5` for the same application id.

This authorization does not close G0, ED-01, D09, or UX-09. It does not authorize production Driver implementation, production authentication, production API integration, hosted database access, remote provisioning, migrations, store publishing, or deployment. H1–H8 and V2-01 remain unauthorized.

---

## Preceding Governance / Merged Phases

### Phase 3M: Merchant Auth & Onboarding Flow Authority
- **Task:** `DILMART-PHASE-3M-MERCHANT-AUTH-ONBOARDING-AUTHORITY-001`
- **PR:** [#33](https://github.com/dilmart-info/Dilmart/pull/33) (Merged & Closed)
- **Source HEAD:** `900c4d4a7e74dc4489ca61b3ad07d3b68fc09bed`
- **Merge SHA:** `182403715c61c5e20a7601e7156f24b6ba2faf9a`
- **Post-Merge Governance Branch:** `governance/pr33-post-merge-phase3m-closure`
- **Post-Merge Verification Evidence:**
  - Critical CI (`DilMart Store Launch Critical PR Quality & Security CI`): run `33955405956` — SUCCESS (5m 37s)
  - Native CI (`Native Foundation CI`): run `33955406045` — SUCCESS (4m 42s)
  - Netlify Production Deploy Gate runs: `33955670917` and `33955627344` — SUCCESS (10s)
  - Netlify publish: SKIPPED (`NETLIFY_PUBLISH_SKIPPED` — `NETLIFY_PRODUCTION_DEPLOY_ENABLED` not enabled, `should_deploy=false`)
  - Render deployment state: UNVERIFIED (`RENDER_DEPLOYMENT_STATE_UNVERIFIED` — no provider telemetry proving deployed commit)
  - Database status: 0 migrations applied, 0 live mutations (`NO_DB_MIGRATION`, `NO_LIVE_DB_MUTATION`).
- **Reference Doc:** [`DILMART_PHASE_3M_MERCHANT_AUTH_ONBOARDING_FLOW_AUTHORITY.md`](file:///d:/DilMart/governance/phases/DILMART_PHASE_3M_MERCHANT_AUTH_ONBOARDING_FLOW_AUTHORITY.md)
- **Target Environments:**
  - `DilMart Main staging Supabase`: `zlmdwhuphuxppxznsgso`
  - `DilMart Main production`: `yssjhxeybitiycdviyrc`
  - `DilMart-Store live/target`: `ztplxqlthuqkuktbznbo`
- **Target Merchant (Preserved Invariant):** `46371607-ba4c-4fd2-bab4-8a6bd9371477` (`DilMart Store`) owned by `roichain7@gmail.com` (`2a72d375-9bab-44d5-83ca-a35a274171c2`).
- **Scope Delivered:**
  - `MerchantsService.updateMerchantStatus`: Promotes owner profile from `merchant_applicant` to `merchant_owner` upon status update to `active`.
  - `MerchantApplicationsService`: Replaced calls to non-existent `approve_merchant_atomic` and `reject_merchant_atomic` RPCs with safe direct queries; added duplicate email and slug conflict validation (`SLUG_EXISTS`, `EXISTING_MERCHANT`, `EXISTING_APPLICATION`, `ACCOUNT_EXISTS`).
  - `AuthService.getContext`: Defensive in-memory elevation of lingering `merchant_applicant` to `merchant_owner` when candidate store is `active`. Strictly read-only with zero database mutations; role promotions to `merchant_owner` are strictly confined to administrative decision routes.
  - `RequireMerchantUser`: Granted access to active merchants directly, eliminating the `/merchant/pending` infinite bounce loop.
  - `MerchantLogin`, `MerchantPending`, `MerchantRegister`: Improved distinct status routing and UI handling for `pending_review`, `active`, `suspended`, and `rejected`.
- **Database Status:** 0 migrations created or applied, 0 live mutations.
- **Verification:**
  - `backend/tests/merchant-auth-onboarding-authority.test.mjs` (8 tests, all pass)
  - `backend/tests/admin-merchant-registration-data.test.mjs` (14 tests, all pass)
  - `src/components/guards/RequireMerchantUser.authority.test.tsx` (5 tests, all pass)
  - `src/pages/merchant/Pending.authority.test.tsx` (4 tests, all pass)
  - Frontend production build: SUCCESS (0 errors).

---

## Preceding Governance / Merged Phases

### Phase 3L: Customer Storefront Purchase Journey Smoke Test
- **Task:** `DILMART-PHASE-3L-STOREFRONT-PURCHASE-JOURNEY-SMOKE-TEST-001`
- **Reference Doc:** [`DILMART_PHASE_3L_STOREFRONT_PURCHASE_JOURNEY_SMOKE_TEST.md`](file:///d:/DilMart/governance/phases/DILMART_PHASE_3L_STOREFRONT_PURCHASE_JOURNEY_SMOKE_TEST.md)
- **Target Environment:** `DilMart-Store` (`ztplxqlthuqkuktbznbo`)
- **Target Merchant:** `46371607-ba4c-4fd2-bab4-8a6bd9371477` (`DilMart Store`)
- **Test Order:** `DUK-260904-0144` (`id: b205c5fc-b07c-4479-b5d1-fbeedcdeba98`)
- **Product Tested:** أداة جيب متعددة الوظائف قابلة للطي (11 في 1) (`SKU: DIL-LIFE-006`, Quantity: 2, Total: 35,000 IQD)
- **Scope Verified:**
  - Category discovery and image rendering across all 7 main categories.
  - Catalog listing, product detail page, and stock availability.
  - Dynamic cart quantity adjustment and price recalculation.
  - Checkout form submission via Cash on Delivery with governorate delivery fee calculation.
  - Automatic inventory decrement (50 -> 48).
  - Merchant notification generation (`[new_order]` for merchant `46371607-ba4c-4fd2-bab4-8a6bd9371477`).
  - Scoped visibility in Merchant Portal (`/merchant/orders`) and Admin Portal (`/admin/orders`).
- **Patch Required:** None (`NO_PATCH_REQUIRED`).
- **Database Status:** 0 migrations, order persisted for audit.


### Phase 3J: Merchant Product Create/Edit Form Multi-Store Mutation Authority
- **Task:** `DILMART-PHASE-3J-MERCHANT-PRODUCT-FORM-MULTI-STORE-AUTHORITY-001`
- **PR:** [#30](https://github.com/dilmart-info/Dilmart/pull/30) (Merged & Closed)
- **Source HEAD:** `520af33385567a8a388163732730e195528312f2`
- **Merge SHA:** `0a55b36aad10477d116cf5cb1e3ddde0c4894b39`
- **Post-Merge Governance Branch:** `governance/pr30-post-merge-phase3j-closure`
- **Post-Merge Verification Evidence:**
  - Critical CI (`DilMart Store Launch Critical PR Quality & Security CI`): run `33873413565` — SUCCESS (5m 37s)
  - Native CI (`Native Foundation CI`): run `33873413586` — SUCCESS (Android 4m 18s, iOS 4m 54s)
  - Netlify Production Deploy Gate run: `33873899428` — SUCCESS
  - Netlify publish: SKIPPED (`NETLIFY_PUBLISH_SKIPPED` — `NETLIFY_PRODUCTION_DEPLOY_ENABLED` not enabled, `should_deploy=false`)
  - Render deployment state: UNVERIFIED (`RENDER_DEPLOYMENT_STATE_UNVERIFIED` — no provider telemetry proving deployed commit)
  - Database status: 0 migrations applied, 0 live mutations.
- **Scope Delivered:**
  - Explicit backend route validation with `ParseUUIDPipe({ version: "4" })` on all product ID parameters.
  - Multi-store fail-closed authority in `products.service.ts`: `getProductById` requires explicit `merchant_id` for merchant roles, validates store membership and active status, scopes product lookup to `merchant_id`, and returns HTTP 403 Forbidden on mismatch.
  - Role separation: `createProduct`, `updateProduct`, and `updateProductStatus` strictly reject `merchant_staff` with HTTP 403 Forbidden.
  - Cross-store IDOR rejection: `updateProduct` verifies that the target product belongs to the caller's store before applying modifications, returning HTTP 403 Forbidden on cross-store attempts.
  - Canonical response contract: `updateProduct` and `updateProductStatus` return canonical `{ ok: true, merchant_id, product_id }` for merchant actors while preserving backward-compatible `{ ok: true }` for admin callers.
  - Frontend Keyed Workspace `<MerchantProductForm key={`${merchantId}-${id || "new"}`} />` guaranteeing instantaneous remount and state wipe when switching stores.
  - Frontend fail-closed verification in `AdminProductForm`: asserts returned `merchant_id` matches active merchant, and in edit mode asserts returned `product_id` matches current product ID. Rejects with error toast and aborts navigation/invalidation on mismatch.
  - Catalog management permissions: disabled inputs, selects, switches, and uploaders via `<fieldset disabled={!canManageCatalog}>` for `merchant_staff`.
- **Verification Suites:**
  - `backend/tests/merchant-product-form-multi-store-authority.test.mjs` (20 tests, all pass)
  - `src/pages/merchant/ProductForm.test.tsx` (8 tests, all pass)
  - `npm --prefix backend test` (292 tests, all pass)
  - CI guards: 3 files, 99 tests passed, 0 violations.
- **Database Status:** 0 migrations applied, 0 live mutations.


---

## Preceding Governance / Merged Phases

### Phase 3I: Merchant Orders List & Operational Multi-Store Authority
- **Task:** `DILMART-PHASE-3I-MERCHANT-ORDERS-MULTI-STORE-AUTHORITY-001`
- **PR:** [#28](https://github.com/dilmart-info/Dilmart/pull/28) (Merged & Closed)
- **Source HEAD:** `9d561b04eb1f32b8b1cd187b18090fa27fc922cb`
- **Merge SHA:** `df7789eb899c23f636ddbcfd94edf53b11aa8e60`
- **Post-Merge Governance Branch:** `governance/pr28-post-merge-phase3i-closure`
- **Post-Merge Verification Evidence:**
  - Critical CI (`DilMart Store Launch Critical PR Quality & Security CI`): run `33864534387` — SUCCESS (14m 4s)
  - Native CI (`Native Foundation CI`): run `33864534384` — SUCCESS (10m 4s; Android 4m 19s, iOS 10m 0s)
  - Netlify Production Deploy Gate runs: `33865323259` and `33865631431` — SUCCESS (7s-12s)
  - Netlify publish: SKIPPED (`NETLIFY_PUBLISH_SKIPPED` — `NETLIFY_PRODUCTION_DEPLOY_ENABLED` not enabled, `should_deploy=false`)
  - Render deployment state: UNVERIFIED (`RENDER_DEPLOYMENT_STATE_UNVERIFIED` — no provider telemetry proving deployed commit)
  - Database status: 0 migrations applied, 0 live mutations.
- **Scope Delivered:**
  - Explicit backend endpoint (`GET /merchants/:id/orders`) with `ParseUUIDPipe({ version: "4" })` and whitelisted query validation (`ListMerchantOrdersQueryDto`).
  - Canonical envelope contract strictly returning `{ merchant_id, orders, total, limit, offset }`.
  - Multi-store fail-closed authority: exact merchant membership check for caller (`merchant_owner`, `merchant_manager`, `merchant_staff`); cross-store IDOR or customer role rejected with HTTP 403 Forbidden.
  - Legacy route lockdown: `OrdersService.listOrdersForMerchant` requires explicit `merchant_id`; silent fallback to first store completely eliminated.
  - Customer PII safe projection: customer phone number, full street address, and `merchant_notes` completely excluded from merchant orders list projection.
  - Frontend Keyed Workspace `<MerchantOrdersWorkspace key={merchantId} merchantId={merchantId} />` with instantaneous filter/pagination reset and zero cross-store data leakage.
  - Strict fail-closed parser `parseCanonicalOrdersResponse`: validates store ID, non-negative totals and amounts, and actively throws security violations if any customer phone, street address, or `merchant_notes` are leaked.
  - Truthful UI states: dedicated `MerchantOrdersSkeleton`, retryable error banner, and empty state.
- **Verification Suites:**
  - `backend/tests/merchant-orders-multi-store-authority.test.mjs` (17 tests, all pass)
  - `src/pages/merchant/Orders.test.tsx` (17 tests, all pass)
  - CI guards: 3 files, 99 tests passed, 0 violations.
- **Database Status:** 0 migrations applied, 0 live mutations.

### Phase 3H: Merchant Dashboard Overview & Analytics Multi-Store Authority
- **Task:** `DILMART-PHASE-3H-MERCHANT-DASHBOARD-OVERVIEW-MULTI-STORE-AUTHORITY-001`
- **PR:** [#26](https://github.com/dilmart-info/Dilmart/pull/26) (Merged & Closed)
- **Source HEAD:** `83a02b907e2712c1c544cd965e448ce7a85823bd`
- **Merge SHA:** `5cf80a80d9d20aa50e78f5f1a5ee057792e0bfbb`
- **Post-Merge Governance Branch:** `governance/pr26-post-merge-phase3h-closure`
- **Post-Merge Verification Evidence:**
  - Critical CI (`DilMart Store Launch Critical PR Quality & Security CI`): run `33851843099` — SUCCESS (14m 17s)
  - Native CI (`Native Foundation CI`): run `33851843164` — SUCCESS (8m 52s)
  - Netlify Production Deploy Gate run: `33853000693` — SUCCESS (8s)
  - Netlify publish: SKIPPED (`NETLIFY_PUBLISH_SKIPPED` — `NETLIFY_PRODUCTION_DEPLOY_ENABLED` not enabled, `should_deploy=false`)
  - Render deployment state: UNVERIFIED (`RENDER_DEPLOYMENT_STATE_UNVERIFIED` — no provider telemetry proving deployed commit)
  - Database status: 0 migrations applied, 0 live mutations.
- **Scope Delivered:**
  - Explicit merchant dashboard endpoint (`GET /merchants/:id/dashboard`) with `ParseUUIDPipe({ version: "4" })` and role-based access control (`super_admin`, `admin`, `merchant_owner`, `merchant_manager`, `merchant_staff`).
  - Hardened related merchant endpoints (`:id/dashboard-stats`, `:id/readiness`, `:id/performance-scorecard`) with `ParseUUIDPipe({ version: "4" })`.
  - Legacy route lockdown: `GET /merchant/dashboard` restricted strictly to platform admins (`super_admin`, `admin`); merchant roles rejected with HTTP 403 Forbidden. The legacy route strictly requires `?merchant_id=` (UUID v4) via `ValidationPipe` and eliminates silent first-store fallback.
  - Canonical response contract: `merchant_id` always injected into response and asserted on frontend to strictly match active store.
  - Fail-closed canonical parser (`parseCanonicalDashboardResponse`): validates `merchant_id`, integer counts, non-negative numbers, ISO timestamps, and strictly rejects negative or NaN `top_products[].revenue` while allowing optional omitted revenue.
  - Frontend runtime crash fix: replaced missing `apiClient.getMerchantDashboard` with official `merchantApi.getMerchantDashboard(merchantId)`.
  - Frontend Keyed Workspace `<MerchantOverviewWorkspace key={merchantId} merchantId={merchantId} />` providing synchronous reset on store switch and eliminating deferred cross-store race conditions.
  - Truthful UI states: dedicated `MerchantOverviewSkeleton` loading state and retryable error banner without displaying misleading zero metrics.
- **Verification Suites:**
  - `backend/tests/merchant-dashboard-multi-store-authority.test.mjs` (13 tests, all pass)
  - `src/pages/merchant/Overview.test.tsx` (14 tests, all pass)
- **Database Status:** 0 migrations applied, 0 live mutations.

### Phase 3G: Merchant Settings Multi-Store Mutation Authority & Push Device Isolation
- **Task:** `DILMART-PHASE-3G-MERCHANT-SETTINGS-MULTI-STORE-MUTATION-AUTHORITY-001`
- **PR:** [#24](https://github.com/dilmart-info/Dilmart/pull/24) (Merged & Closed)
- **Source HEAD:** `f8524b071e856a5b710a5fa03829e11d1d5b2c3f`
- **Merge SHA:** `3bad5f94295c75e1837071f0935c49b83e50385e`
- **Post-Merge Governance Branch:** `governance/pr24-post-merge-phase3g-closure`
- **Post-Merge Verification Evidence:**
  - Critical CI (`DilMart Store Launch Critical PR Quality & Security CI`): run `33810907067` — SUCCESS (6m 13s)
  - Native CI (`Native Foundation CI`): run `33810907084` — SUCCESS (5m 39s)
  - Netlify Production Deploy Gate runs: `33811394027` and `33811444347` — SUCCESS
  - Netlify publish: SKIPPED (`NETLIFY_PUBLISH_SKIPPED` — `NETLIFY_PRODUCTION_DEPLOY_ENABLED` not enabled, `should_deploy=false`)
  - Render deployment state: UNVERIFIED (`RENDER_DEPLOYMENT_STATE_UNVERIFIED` — no provider telemetry proving deployed commit)
  - Database status: 0 migrations applied, 0 live mutations.
- **Scope Delivered:**
  - Explicit settings endpoints (`GET /merchants/:id/settings` and `PATCH /merchants/:id/settings`) with strict UUID and DTO bounds.
  - Canonical settings contract `{ merchant_id, settings_exists, settings }` on read and mutation. When `settings_exists: false`, strictly requires `hasOwnProperty` and explicit literal `null` settings.
  - Legacy settings lockdown: `GET /merchants/settings` and `POST /merchants/settings` restricted to admin/super_admin only; merchant roles rejected with HTTP 403.
  - Explicit push endpoints (`GET`, `POST`, `POST /test`, `DELETE` on `/merchants/:id/push-subscriptions`) with safe projections (no secrets or user_id leaks).
  - Strict ISO-8601 timestamps: `created_at` and `updated_at` must adhere to ISO-8601 format; general parsable non-ISO strings are rejected.
  - Typed push error assertion: when `error` property is present in test push response, strictly asserts non-null, non-undefined string type.
  - Staff device authority: Staff can only register, view, test, and delete their own device; foreign device access returns non-disclosing 404.
  - Decoupled push registration: device registration never mutates global store settings.
  - Fail-closed canonical parsers: strict validation on settings, push devices, registration, delete, test, and readiness payloads.
  - Unified race guards (`isCurrentOperation`): protects all async await boundaries against cross-store data/toast leakage.
  - Preserved shared product image upload; logo upload UI hidden from Staff in Settings.
  - Frontend Keyed Workspace `<MerchantSettingsWorkspace key={merchantId} ... />` with synchronous reset and dirty form protection.
  - Truthful independent loading/error/empty UI states.
- **Verification Suites:**
  - `backend/tests/merchant-settings-multi-store-authority.test.mjs` (33 discrete tests, all pass)
  - `src/pages/merchant/Settings.merchant-switch.test.tsx` (37 tests, all pass)
  - `src/lib/merchant-role-authority.test.ts` (6 tests, all pass)
  - Full frontend suite: 102 files, 1023 tests passed.
  - Full backend suite: 292 tests passed.
  - CI guards: 3 files, 99 tests passed, 0 violations.
- **Database Status:** 0 migrations applied, 0 live mutations.

### Phase 3F: Merchant Customers Privacy & Multi-Store Authority
- **Task:** `DILMART-PHASE-3F-MERCHANT-CUSTOMERS-PRIVACY-MULTI-STORE-AUTHORITY-001`
- **PR:** [#22](https://github.com/dilmart-info/Dilmart/pull/22) (Merged & Closed)
- **Source HEAD:** `d90594389d7d94658b9ca6ed0fb21c0871a7b3e3`
- **Merge SHA:** `a8ba5e052658b7bcce04c75e4fdf9314f25cdb4f`
- **Post-Merge Governance Branch:** `governance/pr22-post-merge-phase3f-closure`
- **Post-Merge Verification Evidence:**
  - Critical CI (`DilMart Store Launch Critical PR Quality & Security CI`): run `33783122855` — success (5m 20s)
  - Native CI (`Native Foundation CI`): run `33783122819` — success (4m 46s)
  - Netlify gate runs: `33783611208` and `33783667116`
  - Final comprehensive Netlify gate: `33783667116` (FRESH=true, CI_OK=true, ALREADY=false, ENABLED=false, decision=false)
  - Both Netlify publish jobs: skipped (`NETLIFY_PUBLISH_SKIPPED` — `NETLIFY_PRODUCTION_DEPLOY_ENABLED` not enabled)
  - Render deployment state: unverified (`RENDER_DEPLOYMENT_STATE_UNVERIFIED` — no provider telemetry proving deployed commit)
  - Database status: 0 migrations applied, 0 live mutations.
- **Scope Delivered:**
  - Dedicated explicit merchant customers endpoint (`GET /merchants/:id/customers`) with strict UUID and query DTO validation (`@MaxLength(100)` on search, `@Max(100)` / `@Min(1)` on limit).
  - Exact merchant membership in `merchant_users` without first-store fallback.
  - Active-store enforcement (`status === 'active'`).
  - Admin/merchant HTTP route separation (`GET /admin/customers` restricted strictly to super_admin/admin; merchant roles rejected with HTTP 403).
  - Canonical merchant_id response contract (`{ merchant_id, items, page, limit, total, hasMore }`).
  - Fail-closed Backend and Frontend payload validation.
  - Masked-only customer identity and phone contract (`phone_masked`: `/^\*{4}\d{4}$/`, `customer_ref`: `/^عميل #[A-F0-9]{4}$/`).
  - No raw customer name/email/phone exposure; extraneous fields dropped from JSON payload and UI.
  - Keyed Workspace (`key={merchantId}`) and merchant-scoped QueryClient isolation.
  - Late resolve/rejection race isolation across store switch.
  - Search and pagination reset on store switch.
  - Truthful loading/error/empty/retry states (loading skeleton, unauthorized banner, unattached banner, retryable error banner, pagination-free empty state).
  - Role authority for owner/manager/staff (`canMerchantViewCustomers`).
  - No migrations and no live operations.
- **Database Status:** 0 migrations applied, 0 live mutations.

---

### Phase 3E: Merchant Coupons Multi-Store Authority & Policy Isolation
- **Task:** `DILMART-PHASE-3E-MERCHANT-COUPONS-MULTI-STORE-AUTHORITY-001`
- **PR:** [#20](https://github.com/dilmart-info/Dilmart/pull/20) (Merged & Closed)
- **Source HEAD:** `11c5158ed8ac3e8701e96d0749547b631a8126ce`
- **Merge SHA:** `7a4b8667dce4f90004efb018df6ac0aee492ac94`
- **Closure PR:** [#21](https://github.com/dilmart-info/Dilmart/pull/21) (`1335c534230e97922da945062f778a98b1c7ed07`)
- **Post-Merge Governance Branch:** `governance/pr20-post-merge-phase3e-closure`
- **Post-Merge Verification Evidence:**
  - Critical CI (`DilMart Store Launch Critical PR Quality & Security CI`): run `33761749597` — success
  - Native CI (`Native Foundation CI`): run `33761749579` — success
  - Netlify gate runs: `33762231769` and `33762263873`
  - Final comprehensive Netlify gate: `33762263873`
  - Both Netlify publish jobs: skipped (`NETLIFY_PRODUCTION_DEPLOY_ENABLED` not enabled)
  - Render deployment state: unverified (no provider telemetry proving deployed commit)
  - Database status: 0 migrations applied, 0 live mutations.
  - Scope delivered:
    - Hardening Merchant Coupons across backend controller/service, frontend workspace, and aligned commercial policy authority.
    - Multi-store isolation with Keyed Workspace (`key={merchantId}`) resetting component-local state and active observers on store switch (cache isolation provided by merchant-scoped query keys).
    - Fail-closed response assertion (`assertCouponsContractMerchantId`) preventing cross-store query data leakage.
    - Edit IDOR closure preventing cross-store coupon mutations via `id` spoofing.
    - Authoritative deletion proving row removal and returning 404 for foreign or non-existent coupons.
    - Role authority gating: `merchant_staff` can view (GET) coupons in read-only mode, but is strictly blocked from upsert and delete operations.
    - Truthful states: dedicated loading skeleton, truthful error banner with retry action, distinct empty state.
    - Server-side and client-side commercial policy enforcement (balanced / strict profiles), failing closed on table read failures with `ServiceUnavailableException` (HTTP 503). Backend and frontend use aligned canonical profile definitions in separate backend/frontend modules.
    - Race condition immunity: late list results are isolated by merchant-scoped query keys and keyed workspace remounting; `isMountedRef` and `liveMerchantIdRef` protect late mutation callbacks, toasts, form resets, and query invalidations.
- **Database Status:** 0 migrations applied, 0 live mutations.

---

### Phase 3D: Merchant Finance Multi-Store Authority & Truthful States
- **Task:** `DILMART-PHASE-3D-MERCHANT-FINANCE-MULTI-STORE-AUTHORITY-001`
- **PR:** [#18](https://github.com/dilmart-info/Dilmart/pull/18) (Merged & Closed)
- **Source HEAD:** `51c798af428d2f68c9cab82ac5671f6509b36c43`
- **Merge SHA:** `5e2293b7b0b5c1f0bd4b362dd030d0923cd7bfa8`
- **Closure PR:** [#19](https://github.com/dilmart-info/Dilmart/pull/19) (`50062823f07a77e4480bddedf22db79f35598cd6`)

### Phase 3C: Merchant Catalog Multi-Store Authority & Operations
- **Task:** `DILMART-PHASE-3C-MERCHANT-CATALOG-MULTI-STORE-AUTHORITY-001`
- **PR:** [#16](https://github.com/dilmart-info/Dilmart/pull/16)
- **Source HEAD:** `dbde3cfcd8d3358ce8103dc8e56bffb91b81b6eb`
- **Main Merge SHA:** `2d147230d73632ca5f12d4106640f61a4bb941d3`
- **Merge Status:** Merged & Closed

### Canonical Repository Governance Sync
- **Task:** `DILMART-CANONICAL-REPOSITORY-GOVERNANCE-SYNC-001`
- **PR:** [#14](https://github.com/dilmart-info/Dilmart/pull/14)
- **Merge SHA:** `9a37e19`
- **Merge Status:** Merged & Closed

### Phase 3B: Merchant Order Detail, Decision Queue, and New Order Operations
- **PR:** [#13](https://github.com/dilmart-info/Dilmart/pull/13)
- **Merge SHA:** `57c8f6b21f95a11403d3928918bbc6c0c78b2e2c`
- **Merge Status:** Merged & Closed

---

## Historical Phase Records

The following items are retained for archival reference only; they do not represent active work.

### Product Readiness Invariant (Historical Safety Snapshot)
- **Task:** `DilMart-STORE-PRODUCT-READINESS-INVARIANT-001`
- **Branch:** `fix/product-readiness-invariant`
- **Legacy PR:** PR `#116` in the predecessor repository
- **Phase entry:** `governance/phases/DilMart_STORE_PRODUCT_READINESS_INVARIANT_001.md`
- **Historical status:**
```text
IMPLEMENTATION_COMPLETE
TARGETED_TESTS_PASS
FRONTEND_BUILD_PASS
BACKEND_BUILD_PASS
MIGRATIONS_CREATED_NOT_APPLIED
DB_GATES_VERIFIED_LOCAL_EPHEMERAL_ONLY
READY_FOR_PULL_REQUEST
NOT_DEPLOYED
```
- **Historical scope:**
  - One authoritative, reusable server-side product readiness definition;
  - Every activation path (create, update, status, quick add, bulk activate, duplicate, CSV import, admin content bulk) enforces it;
  - Quick Add creates a draft instead of publishing an incomplete product;
  - Keep `is_active` / `is_published` / `visibility_status` internally consistent;
  - Do not make existing archived products public;
  - Regression tests proving the old Quick Add bypass is closed.
- **Historical out-of-scope facts:**
  - Migrations were created but not applied;
  - Existing active-but-unready rows were not retro-corrected;
  - No deployment occurred.

### Other Historical Phases
- Admin Merchant Registration Data — `governance/phases/DilMart_ADMIN_MERCHANT_REGISTRATION_DATA_001.md`
- Ard Al Khaleej Private Catalog QA — merged as PR #73
- Short-description DB fixture repair — merged as PR #72
- Emergency Web Production Bundle Runtime Fix — `governance/phases/DilMart_STORE_WEB_PRODUCTION_VENDOR_CHUNK_CLOSURE.md`
- Mobile Safe Area & RTL Hero Carousel — `governance/phases/DilMart_STORE_MOBILE_SAFE_AREA_HERO_CAROUSEL_CLOSURE.md`
- Native App Icon & Splash Branding — `governance/phases/DilMart_STORE_NATIVE_APP_ICON_SPLASH_CLOSURE.md`
- Native Auth Storage & Session Lifecycle (Phase 3) — merged as PR #64

### Unified Email & WhatsApp OTP Authentication (Batch 2B Historical Snapshot)
The OTP initiative remains **not production-enabled** (staging gate / in-memory idempotency P0).

#### Historical Status
```text
BATCH 2B HALTED AT STAGING GATE
IN-MEMORY IDEMPOTENCY — NOT MULTI-INSTANCE SAFE
REAL_OTP_SMOKE=BLOCKED
NOT_PRODUCTION_ENABLED
```

#### Unresolved Supervisor Items
1. `OTP_PROVIDER` in Render production remains unverified.
2. Meta template name, language, type and approval remain unverified.
3. Real-send testing requires an approved `OTP_TEST_PHONE_E164` and explicit send authorization.
4. Durable multi-instance idempotency is required before production OTP enablement.
5. If OTP work resumes, deployment order must be backend first and frontend second.
