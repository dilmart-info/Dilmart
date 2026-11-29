# CLOSURE REPORT — DILMART-DRIVER-05

Integrated Application QA & Functional Completion (development-only)

- Date: 2026-11-29
- Repository: `dilmart-info/Dilmart`
- Branch: `prototype/driver-ui-01-foundation`
- Worktree: `D:\DilMart-driver-ui-01`
- Application: `prototypes/driver-app/` — package `com.dilmart.driver.dev`
- PR: #86 (OPEN, draft — not merged, not deployed)
- Device: Samsung `R58R14KC1HZ` (the authorized device; the Pixel emulator was not used)

## 1. What was implemented

This increment consolidated the synthetic Driver development application so the owner could
test it end to end, under the DRIVER-05 authorization recorded in
`governance/CURRENT_PHASE.md` (2026-11-29). No second product was created, and the loopback
development API (`dilmart-driver-dev-api/1`) was not replaced by a production API.

### 1.1 Consolidation (commit d0d7d48)

- Static fixture values in the UI were replaced. Each one now comes from development-server or
  local state, or shows an explicit unavailable state (`غير متاح`):
  - The fixed counts (`12 / 18`) became derived parcel progress.
  - Distance and ETA show as unavailable.
  - Custody and earnings go through `shownMoney(financeKnown, value)`, so an unknown value
    shows `غير متاح` and never `0`.
  - Sample history, hub name, support reference and vehicle lines were removed.
- Pickup actors still show no cash metric.
- The in-app clock was removed.
- The GPS development override is labeled as an override. A real one-shot fix is labeled as a
  device reading. No background location was added.
- On-device COD and shift close go through the development API.
- The Android back button is handled.
- Debug version is `1.4` / versionCode `5`.

### 1.2 Defects found during owner QA and fixed (TDD: a failing test first, then the fix)

| Commit | Defect found on device | Fix |
|---|---|---|
| 58b2d0f | The camera never decoded the printed synthetic barcodes. The generator clipped the SVG viewBox, so every symbol was missing its stop pattern and right quiet zone. | The viewBox is now sized from the summed module widths. A test decodes every symbol on the sheet. |
| 51f7308 | Each camera scan added a `barcodeScanned` listener and never removed it. Nine stale listeners were observed. | Each scan owns one listener and removes it when the scan settles. |
| 832c420 | After a restart, an old coordinate was shown as if it were a current device reading. The "simulate GPS failure" buttons sat in the driver workflow. | Restore drops the stored position and requires a fresh fix. The simulation buttons moved to أدوات التطوير. |
| 75e5919 | An already-assigned task showed the offer screen again, and arrive-at-merchant was then rejected. | The app resumes at the server-confirmed phase (`PHASE_SCREEN`). |
| 2e15766 | One rejected shift-close stayed blocked forever, because the server replayed the rejection for the fixed idempotency key `shift-end-1`. A closed task was still shown as current. The "pending operations" banner was static. | Each close attempt uses its own key (`shiftEndKey`). Closed tasks are hidden. The banner shows the real pending count. |
| a2a0c95 | On device, COD submit did not move forward, sent `0` for an empty amount, and skipped the mismatch screen. | The amount is validated first. A confirmed collection leads to proof (`pod-confirmed`). |
| 5ea4d03 | Remittance was local-only. The server also let a shift close while collected, unremitted custody existed. | Remittance runs through the simulation ledger (`sim-remit`, `sim-receipt`). The server counts unremitted custody as an open obligation. |
| 718fe2a | The fixture amount `22,000` was shown before the server released it, and `iqd(null)` printed `0`. The return handover was a dead end. | Only amounts released by the server are shown. The return handover finishes through `confirmServer`. |
| 754c7ee | The owner asked for fixed bottom navigation. Dark mode was unreadable. | A fixed icon tab bar sits outside page content, respects the safe area, and hides only while the keyboard is open (detected from viewport height). Dark-mode colors are applied on `.app`. |
| 8a2b1a7 | Duplicate-scan detection was global on the device. A parcel scanned in an earlier task or on an earlier server was rejected forever. | Scans are recorded per task (`task_scans`, primary key `(task_id, barcode)`). |
| e4ff745 | Follow-up to the observations in section 6. An empty manual barcode showed "not in task". | The app asks for a code (`scanNote: "empty"`), stays on the scan screen, and sends nothing. |
| e4ff745 | Testers did not know the counterparty on awaiting screens is simulated. | Awaiting screens (offer, pickup, hub in/out, remit, return) show a development hint pointing to أدوات التطوير → محاكاة رد الخادم. |
| e4ff745 | The debug build wrote decoded barcode payloads to logcat through the Capacitor bridge. | `loggingBehavior: "none"` in `capacitor.config.json`. |
| e4ff745 | The on-device COD re-test found that a mismatched amount (12,000 entered, 15,000 expected) still sent the collection and proof and closed the delivery. The dev server also took the expected amount from the client, so it recorded no discrepancy. | The collection is sent only when the amount matches (`collectionReady`). The mismatch screen offers تعديل المبلغ or تعذر التسليم. The server takes the expected amount from the assigned task and records the discrepancy. |
| e4ff745 | After the server confirmed the delivery OTP, a restart or back navigation showed the OTP screen again, and the server rejected the repeat. The driver was stuck. | Phase `otp` resumes at the amount screen (UI-31). A loaded `otp` phase moves an open OTP screen forward. |

## 2. Files changed (20, isolated to the driver app and governance)

```
governance/CLOSURE_REPORT_DRIVER-05.md
governance/CURRENT_PHASE.md
prototypes/driver-app/README.md
prototypes/driver-app/android/app/build.gradle
prototypes/driver-app/capacitor.config.json
prototypes/driver-app/android/app/src/main/java/com/dilmart/driver/dev/DriverDevPlugin.java
prototypes/driver-app/dev-server/fixtures/build-barcodes.mjs
prototypes/driver-app/dev-server/fixtures/synthetic-barcodes.html
prototypes/driver-app/dev-server/server.mjs
prototypes/driver-app/package.json
prototypes/driver-app/test/app.test.mjs
prototypes/driver-app/test/dev-api.test.mjs
prototypes/driver-app/test/native.test.mjs        (new)
prototypes/driver-app/www/app.css
prototypes/driver-app/www/src/dev-api.js
prototypes/driver-app/www/src/fixtures.js
prototypes/driver-app/www/src/main.js
prototypes/driver-app/www/src/native.js
prototypes/driver-app/www/src/reducer.js
prototypes/driver-app/www/src/render.js
```

No customer-app, backend, migration, workflow or production-config file was touched. The
existing `governance/CLOSURE_REPORT.md` belongs to another task and was not modified. The
dirty `D:\DilMart` worktree was left untouched.

## 3. Tests

| Command | Result | Exit |
|---|---|---|
| `npm test` (`node --test test/app.test.mjs test/dev-api.test.mjs test/native.test.mjs`) | 32 pass / 0 fail | 0 |

New regression tests cover:
- the barcode sheet decoding
- listener removal
- task-scoped scan recording
- the restored position being dropped
- resuming an assigned task at its phase
- per-attempt shift-close keys
- closed-task hiding
- the COD → proof path
- simulated remittance
- server-released amounts only
- return handover
- the tab bar
- server-side custody blocking shift close
- the empty manual barcode
- the awaiting-screen simulation hint
- disabled bridge logging
- COD mismatch not sent, and the server-side expected amount and discrepancy
- no repeat OTP after the server confirmed it

## 4. APK

| Field | Value |
|---|---|
| Path | `prototypes/driver-app/android/app/build/outputs/apk/debug/app-debug.apk` |
| Size | 35,752,255 bytes |
| SHA-256 | `a8dc4e6ce04efe592d7037a7fe231822852fad797dd9b6329d419c48552f0a8b` |
| versionName / versionCode | 1.4 / 5 (confirmed installed on device) |
| applicationId | `com.dilmart.driver.dev` |
| Build | JDK 21.0.11, Gradle 8.14.3, `cap sync android`, `:app:assembleDebug` |
| Source | Built at 17:49 from the working tree that was committed unchanged as e4ff745 |

The APK is a build artifact and is not committed. It was installed with `install -r`, which
keeps app data. No other application was uninstalled.

## 5. Physical-device results (Samsung `R58R14KC1HZ`, owner-assisted)

| Area | Status | Evidence |
|---|---|---|
| Install / launch / restore / no crash | PASS | Installed vc5. No `FATAL` or `AndroidRuntime` errors in logcat. |
| Barcode: optical decode of DM-P-2048, 2049, 2050 | PASS | Real camera decode after the sheet fix. |
| Barcode: duplicate within a task | PASS | Rejected as a duplicate. |
| Barcode: code not in the task, and an invalid code | PASS | Rejected with a message. |
| Barcode: cancel | PASS | The cancel button returned to the scan screen. |
| Barcode: camera permission denied, then recovery | PASS | The denial was shown; allowing in settings restored scanning. |
| Barcode: repeated scans with no listener build-up | PASS | After the fix, one listener per scan. |
| GPS: real one-shot fix | PASS | Labeled `قراءة جهاز`. |
| GPS: in-context permission prompt, denial, recovery | PASS | The owner denied, then the settings button opened app permissions; allowing there refreshed the location. |
| GPS: unavailable or stale | PASS | Simulated from أدوات التطوير only. |
| GPS: override cannot pose as a device fix | PASS | The override label always shows. No background location. |
| Android back button | PASS | Closes a dialog first, then pops in-app history. |
| Workflow A: login → device → shift → offer → pickup | PASS | Confirmed by the server. |
| Workflow B: merchant → scan → partial pickup | PASS | |
| Workflow C: hub inbound / outbound | PASS | |
| Workflow D: offline queue → app restart → server restart → reconnect sync | PASS | With airplane mode on, a scan was queued locally. The app and the dev server were both restarted. When the app came back to the foreground, it synced and the server marked DM-P-2048 as scanned. |
| Workflow E: delivery → OTP → synthetic proof → failed → return | PASS | |
| Workflow F: simulated COD → remit → receipt → shift close | PASS | Simulation ledger only. Shift close was blocked while custody was held, then allowed. |
| Workflow G: notification → tap → opens current task | PASS | Notification posted (id 2048, channel `driver-dev`, importance 4). Tapping it opened MainActivity on the current task's manifest (UI-03 "استلام الطرود", DM-P-2048 shown as scanned) and the notification auto-cancelled. The owner's first attempt did not register a tap (the notification was still posted), so the shade was opened and the tap was performed over adb on the same device. |
| Workflow H: barcode suite | PASS | See the barcode rows above. |
| Fixed tab bar (light, dark, keyboard open) | PASS | Screenshots tab-01..08. |
| Empty manual barcode (e4ff745) | PASS | Stayed on the scan screen with "أدخل رمز الطرد". Nothing was recorded. |
| Awaiting-screen hint (e4ff745) | PASS | Shown on "جاري تأكيد التكليف" after accepting DM-OFFER-3101. |
| No barcode payload in logcat (e4ff745) | PASS | After a manual DM-P-2049 entry, the only logcat line containing it was adbd echoing the test's own `input text` command. No Capacitor bridge lines were logged. |
| COD re-test on a fresh delivery task (e4ff745) | PASS | The development state was reseeded first; the previous synthetic state was backed up outside the repo. Empty amount: validation error, nothing sent. 12,000: mismatch screen, server ledger empty, task still at `otp`. Corrected to 15,000: server ledger expected 15,000, collected 15,000, discrepancy 0; task at `pod`; "تم التسليم" shown. |
| Resume after a confirmed OTP (e4ff745) | PASS | After a force-stop and relaunch, the app opened on the amount screen, not the OTP screen. |

## 6. Observations

Fixed in e4ff745 and verified on the device (see sections 1.2 and 5):
- the awaiting-screen simulation hint
- the empty manual barcode message
- debug bridge logging of decoded payloads
- the on-device COD re-test, which found and fixed two further defects

Still open:
- The app does not sync while in the background. It syncs when it returns to the foreground.
  This is expected, because background work is out of scope.
- The launcher icon and splash are still the Capacitor template. No approved DilMart Driver
  asset exists, and no logo was invented.
- A COD discrepancy can be corrected or the delivery failed. Submitting a delivery *with* a
  discrepancy for review is not implemented. That is a product decision outside this phase.
- The device-approval wait (UI-09) has no hint. It is approved through أدوات التطوير →
  اعتماد الجهاز, not through محاكاة رد الخادم.

## 7. Integration readiness

- [x] UI is separated from transport. The only client transport is `www/src/dev-api.js`.
- [x] Development DTOs, accounts and simulation-ledger actions are isolated and documented as
  not-for-reuse.
- [x] Server-confirmed state is distinguished from local state (`confirmServer`, awaiting flags,
  per-attempt idempotency keys).
- [x] Development controls live only in أدوات التطوير.
- [x] No production endpoints or credentials are present.
- [x] The replacement path is documented in the README.

## 8. Edge cases handled

- Unknown money shows `غير متاح`, never `0`. Amounts appear only after the server releases them.
- Pickup actors see no cash metric.
- A restored position is never shown as a current fix.
- A replayed idempotent rejection no longer blocks retries for good.
- Unremitted collected custody blocks shift close on the server.
- Duplicate scans are scoped per task.
- Timeouts and connection failures are treated as unconfirmed.

## 9. Risks

- Low. Changes are confined to the synthetic development app. Real `remit`, `cod`, `custody`
  and `delivered` commands stay rejected, and only the simulation ledger is exercised.
- Bridge logging is off. Native `DriverDev` logs only cipher and integrity status, with no
  payloads.

## 10. Explicit production blockers (unchanged)

- Production Driver implementation remains UNAUTHORIZED.
- G0 remains OPEN / BLOCKED. ED-01 remains OPEN. D09 remains OPEN unless separately adjudicated.
  UX-09 keeps its actual status.
- None of the following was performed or is authorized: production backend integration,
  production authentication, hosted database access, remote provisioning, DDL or migrations,
  store publishing, deployment, or actual financial operations.
- PR #86 stays a draft. It was not merged and not deployed.

## Status legend

PASS = verified this session · PARTIAL = partly verified, remainder noted · NOT TESTED = not
performed · BLOCKED = governance-gated.
