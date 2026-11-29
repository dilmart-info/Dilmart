# CLOSURE REPORT — DILMART-DRIVER-05

Integrated Application QA & Functional Completion (development-only)

- Date: 2026-11-29
- Repository: `dilmart-info/Dilmart`
- Branch: `prototype/driver-ui-01-foundation`
- Worktree: `D:\DilMart-driver-ui-01`
- Application: `prototypes/driver-app/` — package `com.dilmart.driver.dev`
- PR: #86 (OPEN, draft — not merged, not deployed)

## 1. What was implemented

This increment consolidated the existing synthetic Driver development application so it is
coherent for full owner testing, under the DRIVER-05 authorization recorded in
`governance/CURRENT_PHASE.md` (2026-11-29). No second product was created and the
loopback development API (`dilmart-driver-dev-api/1`) was not replaced by a production API.

- Replaced misleading static fixture UI data with values derived from development-server /
  local state, or an explicit unavailable state (`غير متاح`):
  - Fixed task counts (`12 / 18`) → derived parcel progress (`done / total`).
  - Static distance / ETA (`2.4 كم`, `8 دقائق`, `00:32`, `00:28`) → `غير متاح`.
  - Static custody / earnings (`125,000`) → `shownMoney(financeKnown, value)`; unknown
    custody renders `غير متاح`, never `0`.
  - Static "last shift = 12", sample history, hub name, support ref, vehicle line → removed
    or replaced with "not supplied by development server".
- Pickup actors continue to show no cash metric (role isolation preserved on home, end-shift,
  cash, custody screens).
- Removed the artificial in-app status-bar clock (now only the Android system clock shows).
- GPS: development location is labeled an override (`تجاوز تطوير، ليست قراءة جهاز`); a real
  one-shot fix is labeled a device reading (`قراءة جهاز`). An override never masquerades as a
  device GPS fix. No background location.
- Connected remaining device actions to the same loopback API: on-device COD submit and shift
  close now route through the dev simulation/transition API; real `remit`/`cod`/`custody`/
  `delivered` stay rejected; financial testing stays on the simulation ledger.
- Added Android hardware back-button handling (`listenForBack`): closes an open dialog, else
  pops in-app history.
- README: documented exactly how a future approved Driver backend replaces `www/src/dev-api.js`
  (origin, contract name, forbidden reuse) without implementing it.
- Version: debug `versionName 1.4`, `versionCode 5`, same application id.

## 2. Files changed (10)

```
governance/CURRENT_PHASE.md                     (DRIVER-05 authorization record)
prototypes/driver-app/README.md                 (dev-API replacement notes)
prototypes/driver-app/android/app/build.gradle  (1.4 / vc5)
prototypes/driver-app/test/app.test.mjs         (+1 test: unknown money/distance; finance sim flow)
prototypes/driver-app/www/app.css               (overflow-wrap, nav sizing)
prototypes/driver-app/www/src/fixtures.js        (actor id, financeKnown)
prototypes/driver-app/www/src/main.js            (close-task, device COD sim, back button, actor)
prototypes/driver-app/www/src/native.js          (snapshot actor/financeKnown, listenForBack)
prototypes/driver-app/www/src/reducer.js         (finance-simulated, close-task, override shift)
prototypes/driver-app/www/src/render.js          (derived/unavailable values, clock removed)
```

Change surface is isolated to `prototypes/driver-app/` plus the governance authorization file.
No customer-app, backend, migration, workflow, or production-config files were touched.

## 3. Tests — commands, counts, exit codes

| Command | Result | Exit |
|---|---|---|
| `npm test` (`node --test test/app.test.mjs test/dev-api.test.mjs`) | 15 pass / 0 fail | 0 |

Automated walkthrough coverage includes: catalog lists 54 reference frames; hybrid flow
reaches every reference frame; unknown money/distance stay unlabeled; pickup isolation of
customer + cash; simulation-only finance; failed-delivery → return; durable restore after
restart; timeout/connection treated as unconfirmed.

PR #86 CI at HEAD `95434954` (pre-commit): all 3 checks SUCCESS — "Build, Lint, Test & Guard
Baseline", "Android Foundation", "iOS Foundation". CI re-runs on the new push.

## 4. APK

| Field | Value |
|---|---|
| Path | `prototypes/driver-app/android/app/build/outputs/apk/debug/app-debug.apk` |
| Size | 35,751,049 bytes (~34.1 MB) |
| SHA-256 | `99aef1f8d94fbb3cbc6c9b5e4e9b821a6437c85bf41eb1ac05f3166ee47b8b01` |
| versionName / versionCode | 1.4 / 5 |
| applicationId | `com.dilmart.driver.dev` |
| Build JDK / Gradle | JDK 21.0.11 / Gradle 8.14.3 |

Built from synced web assets (`cap sync android`, 7 Capacitor plugins). APK is a build
artifact and is NOT committed.

## 5. Physical-device results (Samsung `R58R14KC1HZ`)

Install `-r` (data preserved): **Success**, installed versionCode 5 / versionName 1.4.
Launch `am start .MainActivity`: splash cleared, MainActivity rendered 1080×2340, no
AndroidRuntime/FATAL in logcat. Durable state restored from prior install.

| Item | Status | Note |
|---|---|---|
| Install on authorized Samsung | PASS | data preserved; Pixel emulator untouched |
| Launch / render / restore / no crash | PASS | home + scan screens captured on device |
| Home (UI-01) derived data, clock removed | PASS | shows `1 / 3`, "tasks unavailable", distance `غير متاح`, pickup = no cash |
| Scan screen native entry | PARTIAL | camera-scan button + test codes DM-P-2048/49/50 + manual fallback shown on device; optical decode NOT TESTED |
| Guided A–H full workflows on device | NOT TESTED | needs owner-driven interaction |

## 6. API-only / automated results

All 54 reference frames render and the full synthetic logistics lifecycle (login → device
approval → shift → dispatch → pickup → merchant → scan → partial → hub inbound/outbound →
delivery → OTP → synthetic POD → failed → return → synthetic cash/remit → history → offline
recovery → shift closure) is exercised by the automated suite (15/15). These are automated,
not device walkthroughs, and are reported separately per the brief.

## 7. Native feature results

| Feature | Status | Note |
|---|---|---|
| Barcode — UI, test fixtures, manual fallback | PARTIAL | verified on device; real optical decode NOT TESTED (owner + printed `dev-server/fixtures/synthetic-barcodes.html`) |
| Barcode — duplicate / invalid / cancel / permission-denied | NOT TESTED | require camera session with owner |
| GPS — override vs real-fix labeling | PASS (logic + automated) | asserted in tests; real one-shot fix NOT TESTED on device |
| GPS — denial / stale / retry | PASS (automated) | reducer paths covered |
| Back-button navigation | PARTIAL | handler added (`listenForBack`); on-device press NOT TESTED |
| Network / offline queue / restart / server-restart / secure storage / notification tap | NOT TESTED (device) | covered by automated restore/offline tests; device run needs owner |

No background location. Development override cannot present as a real GPS fix.

## 8. Visual evidence

- `drv-01-launch.png` — home (UI-01): RTL Arabic, Tajawal, no in-app clock, derived `1 / 3`,
  unavailable distance/ETA, pickup role shows no cash custody, bottom nav.
- `drv-02-scan.png` — scan: camera-scan button, test codes, manual fallback.

(Screenshots captured from the Samsung device this session; stored with the session, not committed.)

## 9. Integration readiness checklist

- [x] UI separated from transport: reducer never calls the network; only client transport is
  `www/src/dev-api.js`.
- [x] Development-only DTOs / dev accounts / simulation ledger actions isolated and documented
  as not-for-reuse by a production backend.
- [x] Mock vs API adapters distinguishable (`adapters.js`, `onDevice()` gating).
- [x] Server-confirmed state distinguished from local (`confirmServer`, awaiting flags,
  "pending" dialogs; local-only start labeled as such).
- [x] Development controls behind أدوات التطوير (DEV screen), separable from normal workflow.
- [x] No production endpoints or credentials present.
- [x] Replacement path documented in README (replace `dev-api.js`, map responses to existing
  reducer actions; do not reuse `X-Dev-Dispatch`, dev accounts, or simulation actions; client
  must not send `user_id`/`merchant_id`/totals/price as authority).

## 10. Edge cases handled

- Unknown custody/earnings render `غير متاح`, never `0`.
- Pickup role never shows a cash metric on any screen.
- Development location override explicitly labeled, never shown as a device fix.
- Timeout / connection failure treated as unconfirmed (no optimistic state).
- Durable restore after app restart.

## 11. Known limitations / remaining actual defects

- Full guided physical-device walkthroughs (targets A–H) require owner-driven interaction —
  NOT TESTED this session.
- Real optical barcode decode (and duplicate/invalid/cancel/permission paths) NOT TESTED —
  needs owner + printed fixture sheet.
- Real one-shot GPS fix on device NOT TESTED.
- Launcher icon / splash remain the Capacitor template — no approved DilMart Driver asset found
  in the repo. Recorded as a small outstanding branding item; no logo invented.
- Residual unused `clock` field remains in state (no longer rendered); harmless.

No functional defect was found during this session's QA within the authorized scope.

## 12. Risks

- Low: changes isolated to the synthetic development app; customer app, backend, and production
  config untouched. All automated tests green. Real financial/custody commands remain blocked;
  only the simulation ledger is exercised.

## 13. Explicit production blockers (unchanged)

- Production Driver implementation remains UNAUTHORIZED.
- G0 remains OPEN / BLOCKED. ED-01 remains OPEN. D09 remains OPEN unless separately adjudicated.
  UX-09 retains its actual status.
- No production backend integration, production authentication, hosted database access, remote
  provisioning, DDL/migrations, store publishing, or deployment performed or authorized.
- `NETLIFY_PRODUCTION_DEPLOY_ENABLED` is a gate; publish occurs only when the variable is exactly
  `true`. No deploy triggered.

## Status legend

PASS = verified this session · PARTIAL = partly verified, remainder noted · NOT TESTED =
requires owner/device interaction not performed · BLOCKED = governance-gated.
