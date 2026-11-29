import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { FRAME_IDS } from "../www/src/catalog.js";
import { createState } from "../www/src/fixtures.js";
import { reduce } from "../www/src/reducer.js";
import { render } from "../www/src/render.js";
import { nativeAdapters } from "../www/src/adapters.js";
import { PATTERNS } from "../dev-server/fixtures/build-barcodes.mjs";
import { shiftEndKey } from "../www/src/dev-api.js";

const root = new URL("../www/", import.meta.url);
const source = ["index.html", "app.css", "src/main.js", "src/native.js", "src/dev-api.js", "src/reducer.js", "src/render.js", "src/fixtures.js", "src/adapters.js"]
  .map((name) => readFileSync(new URL(name, root), "utf8")).join("\n");
const serverSource = readFileSync(new URL("../dev-server/server.mjs", import.meta.url), "utf8");

function walk(scenario, actions) {
  const seen = new Set();
  let state = createState(scenario);
  seen.add(state.screen);
  for (const action of actions) {
    state = reduce(state, action);
    seen.add(state.screen);
  }
  return { state, seen };
}

const signIn = [
  { type: "sign-in", phone: "07701234567", code: "482196" },
  { type: "verify", code: "482196" },
  { type: "device-request" },
  { type: "server-confirm" },
  { type: "device-continue" },
  { type: "location-deny" },
  { type: "go-off-shift" },
  { type: "location-allow" },
  { type: "start-readiness" },
  { type: "confirm-shift" },
  { type: "close-dialog" },
];

test("catalog lists 54 reference frames", () => {
  assert.equal(new Set(FRAME_IDS).size, 54);
  assert.equal(FRAME_IDS[0], "UI-01");
  assert.equal(FRAME_IDS.at(-1), "UI-54");
});

test("unknown money and distances stay unlabeled as measurements", () => {
  const pickup = render({ ...createState("pickup"), screen: "UI-01", shift: "active" });
  const delivery = render({ ...createState("delivery"), screen: "UI-01", shift: "active", financeKnown: false, held: 125000 });
  const cash = render({ ...createState("delivery"), screen: "UI-34", shift: "active", financeKnown: false, held: 125000 });
  for (const html of [pickup, delivery, cash]) {
    assert.equal(html.includes("12 / 18"), false);
    assert.equal(html.includes("2.4"), false);
    assert.equal(html.includes("125,000"), false);
    assert.equal(html.includes("09:41"), false);
  }
  assert.match(delivery, /غير متاح/);
  assert.match(render({ ...createState("pickup"), screen: "UI-13", location: "override", device: "approved" }), /ليست قراءة جهاز/);
  assert.match(render({ ...createState("pickup"), screen: "UI-13", location: "allowed", position: { lat: 33.3, lng: 44.4 }, device: "approved" }), /قراءة جهاز/);
});

test("bottom navigation is a fixed tab bar outside the page content", () => {
  const screens = ["UI-01", "UI-03", "UI-20", "UI-34", "UI-43", "UI-51"];
  for (const screen of screens) {
    const html = render({ ...createState("delivery"), shift: "active", screen, customer: { name: "x", area: "y", phone: "z" } });
    const stackEnd = html.indexOf("</div><nav");
    assert.ok(stackEnd > 0, `${screen}: tab bar follows the page content instead of sitting inside it`);
    const bar = html.slice(html.indexOf('<nav class="tabbar"'), html.indexOf("</nav>"));
    assert.equal((bar.match(/<button /g) || []).length, 5, `${screen}: five tabs`);
    assert.equal((bar.match(/<svg /g) || []).length, 5, `${screen}: every tab has an icon`);
    assert.match(bar, /aria-current="page"/, `${screen}: one tab is current`);
    assert.match(html, /class="stack with-tabbar"/, `${screen}: content leaves room for the bar`);
  }
  const login = render({ ...createState("pickup"), screen: "UI-07" });
  assert.equal(login.includes("tabbar"), false, "no tab bar on sign-in screens");
});

test("a server-confirmed return handover does not wait for another confirmation", () => {
  const atReturn = { ...createState("hybrid"), shift: "active", screen: "UI-39", returnTask: { id: "R", merchant: "m", parcel: "p" } };
  const local = reduce(atReturn, { type: "return-handover" });
  assert.equal(local.screen, "UI-40");
  assert.equal(local.awaiting, "return");
  const confirmed = reduce(atReturn, { type: "return-handover", server: true });
  assert.equal(confirmed.awaiting, null);
  assert.notEqual(confirmed.screen, "UI-40");
  assert.equal(confirmed.returnTask.status, "handed-sim");
});

test("a server-loaded task shows only the amount the server released", () => {
  const hybrid = { ...createState("hybrid"), shift: "active", offer: "confirmed" };
  const withheld = reduce(hybrid, { type: "tasks-loaded", task: { id: "DM-TASK-4101", version: 6, stage: "pickup", phase: "hub-confirmed", parcels: [] } });
  const outbound = render({ ...withheld, screen: "UI-26" });
  assert.equal(outbound.includes("22,000"), false, "no fixture amount before the server releases it");
  assert.match(outbound, /غير متاح/);
  const released = reduce(withheld, { type: "tasks-loaded", task: { id: "DM-TASK-4101", version: 7, stage: "delivery", phase: "assigned", parcels: [], codAmount: 22000, customer: { name: "x", area: "y" } } });
  assert.match(render({ ...released, screen: "UI-26" }), /22,000/);
  const unknown = { ...createState("delivery"), shift: "active", codExpected: null, codActual: null, customer: { name: "x", area: "y", phone: "z" } };
  for (const screen of ["UI-04", "UI-28", "UI-31", "UI-32"]) {
    assert.equal(render({ ...unknown, screen }).includes("<bdi>0</bdi> د.ع"), false, `${screen} shows an unknown amount as zero`);
  }
});

test("simulated remittance follows the server ledger and needs a server receipt", () => {
  const held = reduce({ ...createState("delivery"), shift: "active", screen: "UI-34" }, { type: "finance-simulated", collected: 15000, earnings: 1500, remittance: "none", receipt: null });
  assert.equal(held.held, 15000);
  assert.equal(held.pendingRemit, 0);
  const pending = reduce(reduce(held, { type: "close-dialog" }), { type: "finance-simulated", collected: 15000, earnings: 1500, remittance: "pending", receipt: null });
  assert.equal(pending.pendingRemit, 15000);
  assert.equal(pending.held, 15000, "custody stays until acknowledged");
  const atPending = reduce({ ...pending, dialog: null }, { type: "remit-submit" });
  assert.equal(atPending.screen, "UI-35");
  assert.equal(reduce(atPending, { type: "receipt-simulated" }).screen, "UI-35", "no local receipt");
  const acked = reduce(reduce(atPending, { type: "finance-simulated", collected: 15000, earnings: 1500, remittance: "simulated", receipt: "SIM-RCP-DM-DRV-022" }), { type: "receipt-simulated", server: true });
  assert.equal(acked.screen, "UI-36");
  assert.equal(acked.held, 0);
  assert.equal(acked.pendingRemit, 0);
  assert.equal(acked.receipt, "SIM-RCP-DM-DRV-022");
  assert.equal(acked.awaiting, null);
});

test("a server-confirmed synthetic proof of delivery leaves the amount screens", () => {
  const atCod = { ...createState("delivery"), shift: "active", screen: "UI-31", codExpected: 15000 };
  const exact = reduce(atCod, { type: "cod-submit", amount: "15000" });
  assert.equal(exact.error, "");
  const delivered = reduce(exact, { type: "pod-confirmed", server: true });
  assert.equal(delivered.screen, "UI-33");
  assert.equal(delivered.delivery, "confirmed-sim");
  assert.equal(delivered.awaiting, null);
  const diff = reduce(atCod, { type: "cod-submit", amount: "12000" });
  assert.equal(diff.screen, "UI-32", "a mismatch is shown before the proof is sent");
  assert.equal(reduce(diff, { type: "pod-confirmed", server: true }).screen, "UI-33");
  assert.ok(reduce(atCod, { type: "cod-submit", amount: "" }).error, "an empty amount is rejected locally");
  assert.equal(reduce(atCod, { type: "pod-confirmed" }).screen, "UI-31", "no local completion without the server");
});

test("a closed task is not shown as the next task or as parcels in custody", () => {
  const closed = { ...createState("pickup"), shift: "active", offer: "confirmed", taskId: "DM-TASK-2048", stage: "done", phase: "closed", sync: [] };
  const home = render({ ...closed, screen: "UI-01" });
  assert.doesNotMatch(home, /في المهمة المعينة/);
  assert.match(home, /لا مهمة معينة/);
  assert.doesNotMatch(home, new RegExp(closed.merchant), "no merchant shown without an active task");
  const end = render({ ...closed, screen: "UI-14" });
  assert.doesNotMatch(end, /عمليات معلقة/, "no pending banner without pending operations");
  assert.doesNotMatch(end, /DM-P-2048/, "handed-over parcels are not listed in custody");
  assert.match(end, /طلب إنهاء الوردية/);
  const pending = render({ ...closed, screen: "UI-14", sync: [{ id: "scan-1", label: "مسح", status: "pending", kind: "scan" }] });
  assert.match(pending, /عمليات معلقة/);
  assert.match(pending, /<bdi>1<\/bdi>/);
});

test("a shift close retried after an obligations rejection uses a new idempotency key", () => {
  const open = { ...createState("pickup"), shift: "active", shiftVersion: 1 };
  assert.equal(open.shiftEndAttempt, 0);
  const rejected = reduce(open, { type: "review-open", server: true });
  assert.equal(rejected.shiftEndAttempt, 1, "server rejection starts a new attempt");
  assert.equal(reduce(open, { type: "review-open" }).shiftEndAttempt, 0, "local review does not");
  assert.notEqual(shiftEndKey(1, open.shiftEndAttempt), shiftEndKey(1, rejected.shiftEndAttempt));
  assert.notEqual(shiftEndKey(1, 0), "shift-end-1", "does not collide with keys from older builds");
  const restored = reduce(createState("pickup"), { type: "restore", state: { ...rejected, storeVersion: 1, scenario: "pickup" } });
  assert.equal(restored.shiftEndAttempt, 1, "attempt survives restart");
});

test("opening an already assigned task goes to its current stage, not a new offer", () => {
  const assigned = { ...createState("pickup"), shift: "active", screen: "UI-01", offer: "confirmed", taskId: "DM-TASK-2048" };
  assert.equal(reduce({ ...assigned, stage: "pickup" }, { type: "open-offer" }).screen, "UI-19");
  assert.equal(reduce({ ...assigned, stage: "hub" }, { type: "open-offer" }).screen, "UI-23");
  assert.equal(reduce({ ...assigned, stage: "delivery" }, { type: "open-offer" }).screen, "UI-28");
  assert.equal(reduce({ ...assigned, stage: "return" }, { type: "open-offer" }).screen, "UI-39");
  assert.equal(reduce({ ...assigned, offer: "open" }, { type: "open-offer" }).screen, "UI-02");
  assert.equal(reduce({ ...assigned, stage: "done" }, { type: "open-offer" }).screen, "UI-02");
  const loaded = (phase) => reduce(assigned, { type: "tasks-loaded", task: { id: "DM-TASK-2048", version: 4, stage: "pickup", phase, parcels: [] } });
  assert.equal(reduce(loaded("merchant"), { type: "open-offer" }).screen, "UI-03", "already arrived resumes at the manifest");
  assert.equal(reduce(loaded("pickup-complete"), { type: "open-offer" }).screen, "UI-23");
  assert.equal(reduce(loaded("hub"), { type: "open-offer" }).screen, "UI-24");
  assert.equal(reduce(loaded("hub-inbound"), { type: "open-offer" }).screen, "UI-25");
  assert.equal(reduce(loaded("hub-confirmed"), { type: "open-offer" }).screen, "UI-26", "hub already acknowledged");
  assert.equal(reduce(loaded("closed"), { type: "open-offer" }).screen, "UI-02");
});

test("a restored session never presents an old coordinate as a device reading", () => {
  const live = reduce({ ...createState("pickup"), screen: "UI-51" }, { type: "position", position: { lat: 33.3, lng: 44.4, accuracy: 20 } });
  assert.match(render(live), /قراءة جهاز/);
  const saved = { ...live, storeVersion: 1, scenario: "pickup" };
  const restored = reduce(createState("pickup"), { type: "restore", state: saved });
  assert.equal(restored.position, null);
  assert.notEqual(restored.location, "allowed");
  const html = render({ ...restored, screen: "UI-51" });
  assert.equal(html.includes("33.30000"), false);
  assert.doesNotMatch(html, /قراءة جهاز:/);
  assert.equal(html.includes('data-action="gps-stale"'), false, "failure simulation stays in development tools");
  const permissions = render({ ...createState("pickup"), screen: "UI-10", device: "approved" });
  assert.equal(permissions.includes('data-action="location-deny"'), false, "denial simulation stays in development tools");
  assert.match(render({ ...createState("pickup"), screen: "DEV" }), /data-action="location-deny"/);
  assert.equal(reduce(createState("pickup"), { type: "restore", state: { ...saved, location: "override" } }).location, "override");
});

test("barcode fixture sheet draws complete, decodable Code 128 symbols", () => {
  const sheet = readFileSync(new URL("../dev-server/fixtures/synthetic-barcodes.html", import.meta.url), "utf8");
  const symbols = [...sheet.matchAll(/<svg[^>]*viewBox="0 0 (\d+) \d+"[^>]*>(.*?)<\/svg>/g)];
  const decoded = symbols.map(([, width, body]) => {
    const bars = [...body.matchAll(/<rect x="(\d+)" y="0" width="(\d+)" height="90"\/>/g)].map(([, x, w]) => [Number(x), Number(w)]);
    const end = bars.at(-1)[0] + bars.at(-1)[1];
    assert.ok(bars[0][0] >= 10, "left quiet zone");
    assert.ok(Number(width) - end >= 10, `right quiet zone inside viewBox (${end} of ${width})`);
    const widths = [];
    bars.forEach(([x, w], index) => {
      widths.push(w);
      if (index < bars.length - 1) widths.push(bars[index + 1][0] - (x + w));
    });
    assert.equal(widths.slice(-7).join(""), PATTERNS[106], "stop pattern");
    const values = [];
    for (let index = 0; index < widths.length - 7; index += 6) values.push(PATTERNS.indexOf(widths.slice(index, index + 6).join("")));
    assert.equal(values[0], 104, "start code B");
    const data = values.slice(1, -1);
    const sum = [104, ...data].reduce((total, value, index) => total + value * (index === 0 ? 1 : index), 0);
    assert.equal(values.at(-1), sum % 103, "checksum");
    return String.fromCharCode(...data.map((value) => value + 32));
  });
  for (const code of ["DM-P-2048", "DM-P-2049", "DM-P-2050"]) assert.ok(decoded.includes(code), code);
});

test("pickup scenario hides customer and cash-on-delivery", () => {
  const state = createState("pickup");
  assert.equal(state.customer, null);
  assert.equal(state.codExpected, null);
  const blocked = reduce({ ...state, shift: "active", screen: "UI-01" }, { type: "delivery-route" });
  assert.equal(blocked.screen, "UI-01");
  assert.match(blocked.dialog.text, /مندوب الجمع/);
  const html = render({ ...state, screen: "UI-28", shift: "active" });
  assert.equal(html.includes("07700000000"), false);
  assert.equal(html.includes("سارة"), false);
  const home = render({ ...state, screen: "UI-01", shift: "active" });
  assert.equal(home.includes("العهدة النقدية"), false);
});

test("hybrid flow reaches every reference frame", () => {
  const { state, seen } = walk("hybrid", [
    ...signIn,
    { type: "theme", theme: "dark" },
    { type: "theme", theme: "light" },
    { type: "open-offer" },
    { type: "expire-offer" },
    { type: "home" },
    { type: "open-offer" },
    { type: "decline-offer" },
    { type: "open-offer" },
    { type: "accept-offer" },
    { type: "check-offer" },
    { type: "close-dialog" },
    { type: "server-confirm" },
    { type: "navigate" },
    { type: "gps-stale" },
    { type: "back" },
    { type: "arrive-merchant" },
    { type: "open-pickup" },
    { type: "damaged" },
    { type: "open-pickup" },
    { type: "open-scanner" },
    { type: "scan-bad" },
    { type: "open-pickup" },
    { type: "partial" },
    { type: "handover" },
    { type: "server-confirm" },
    { type: "hub-scan" },
    { type: "hub-review" },
    { type: "server-confirm" },
    { type: "outbound-review" },
    { type: "server-confirm" },
    { type: "customer-arrive" },
    { type: "delivery-detail" },
    { type: "open-otp" },
    { type: "otp-submit", code: "482196" },
    { type: "cod-submit", amount: "1" },
    { type: "server-confirm" },
    { type: "cash" },
    { type: "remit" },
    { type: "finance-simulated", collected: 1, earnings: 0, remittance: "pending" },
    { type: "close-dialog" },
    { type: "remit-submit" },
    { type: "server-confirm" },
    { type: "earnings" },
    { type: "ledger" },
    { type: "fail-delivery" },
    { type: "return-task" },
    { type: "return-handover" },
    { type: "sync" },
    { type: "sync-check" },
    { type: "recovery" },
    { type: "profile" },
    { type: "vehicle" },
    { type: "notifications" },
    { type: "support" },
    { type: "safety" },
    { type: "task-history" },
    { type: "settings" },
    { type: "end-shift" },
    { type: "review-open" },
  ]);
  assert.deepEqual(FRAME_IDS.filter((id) => !seen.has(id)), []);
  assert.equal(state.shift, "active");
  assert.equal(state.customer.name, "أحمد ناصر");
});

test("login failure and denied location do not start a shift", () => {
  const failed = reduce(createState("pickup"), { type: "sign-in", phone: "0770", code: "000000" });
  assert.equal(failed.screen, "UI-07");
  const denied = walk("permission-denied", [
    { type: "sign-in", phone: "07701234567", code: "482196" },
    { type: "verify", code: "482196" },
    { type: "device-request" },
    { type: "server-confirm" },
    { type: "device-continue" },
    { type: "location-deny" },
    { type: "go-off-shift" },
    { type: "start-readiness" },
  ]);
  assert.equal(denied.state.screen, "UI-11");
  assert.equal(denied.state.shift, "off");
});

test("offer acceptance does not assign the task", () => {
  let state = createState("delivery");
  for (const action of [...signIn, { type: "open-offer" }, { type: "accept-offer" }, { type: "check-offer" }]) state = reduce(state, action);
  assert.equal(state.screen, "UI-15");
  assert.equal(state.offer, "pending");
  assert.equal(state.dialog.title, "ما زال التكليف معلقاً");
});

test("barcode classification and local sync stay inside the synthetic contract", () => {
  const base = { ...createState("pickup"), shift: "active", screen: "UI-20" };
  const invalid = reduce(base, { type: "scan-code", code: "NOT-A-PARCEL" });
  assert.equal(invalid.screen, "UI-21");
  assert.equal(invalid.scanNote, "invalid");
  const once = reduce(base, { type: "scan-code", code: "DM-P-2048" });
  assert.equal(once.parcels.find((item) => item.id === "DM-P-2048").status, "scanned");
  const twice = reduce(once, { type: "scan-code", code: "DM-P-2048" });
  assert.equal(twice.screen, "UI-21");
  assert.equal(twice.scanNote, "duplicate");
  const blocked = reduce({ ...createState("cash"), pendingRemit: 1000, held: 1000 }, { type: "local-sync" });
  assert.equal(blocked.held, 1000);
  assert.equal(blocked.dialog.title, "لا تُحسم العهدة محلياً");
});

test("development source does not call production systems", () => {
  for (const token of ["supabase", "XMLHttpRequest", "navigator.geolocation", "ztplxqlthuqkuktbznbo", "yssjhxeybitiycdviyrc", "zlmdwhuphuxppxznsgso", "maps.google", "fcm.googleapis"]) {
    assert.equal(source.toLowerCase().includes(token.toLowerCase()), false, token);
    assert.equal(serverSource.toLowerCase().includes(token.toLowerCase()), false, token);
  }
  assert.equal(source.split("fetch(").length - 1, 1);
  assert.equal(source.includes('|| "DM-TASK-2048"'), false);
  assert.match(source, /const ORIGIN = "http:\/\/127\.0\.0\.1:8787"/);
  assert.equal(serverSource.includes("8787"), true);
  assert.equal(serverSource.includes("/driver/v2"), false);
  assert.equal(nativeAdapters.commands.send().delivered, false);
  assert.equal(nativeAdapters.maps.open().opened, false);
});

test("a held scan stays unconfirmed until the development server accepts it", () => {
  const base = { ...createState("pickup"), shift: "active", screen: "UI-20" };
  const held = reduce(base, { type: "scan-code", code: "DM-P-2048", hold: true });
  assert.equal(held.parcels.find((item) => item.id === "DM-P-2048").status, "expected");
  assert.equal(held.scanNote, "pending");
  assert.equal(held.sync.at(-1).status, "pending");
  const rejected = reduce(held, { type: "sync-result", results: [{ id: "scan-DM-P-2048", outcome: "rejected", code: "duplicate", parcelId: "DM-P-2048" }] });
  assert.equal(rejected.parcels.find((item) => item.id === "DM-P-2048").status, "expected");
  assert.equal(rejected.scanNote, "duplicate");
  assert.equal(rejected.held, base.held);
  const confirmed = reduce(held, { type: "sync-result", results: [{ id: "scan-DM-P-2048", outcome: "confirmed", parcelId: "DM-P-2048", version: 2 }] });
  assert.equal(confirmed.parcels.find((item) => item.id === "DM-P-2048").status, "scanned");
  assert.equal(confirmed.taskVersion, 2);
  assert.equal(confirmed.sync.find((item) => item.id === "scan-DM-P-2048").status, "confirmed");
  assert.equal(confirmed.scanNote, "server");
});

test("pickup task loading discards customer and cash fields", () => {
  const loaded = reduce(createState("pickup"), {
    type: "tasks-loaded",
    task: {
      id: "DM-TASK-2048",
      version: 3,
      merchant: "متجر الأفق",
      parcels: [{ id: "DM-P-2048", label: "طرد", status: "expected" }],
      customer: { name: "تسريب", phone: "07700000000" },
      codAmount: 15000,
    },
  });
  assert.equal(loaded.customer, null);
  assert.equal(loaded.codExpected, null);
  assert.equal(loaded.taskVersion, 3);
  const blocked = reduce({ ...createState("cash"), pendingRemit: 1000, held: 1000 }, {
    type: "sync-result",
    results: [{ id: "remit-demo", outcome: "rejected", code: "blocked" }],
  });
  assert.equal(blocked.held, 1000);
  assert.equal(blocked.pendingRemit, 1000);
  assert.equal(blocked.dialog.title, "لا تُحسم العهدة محلياً");
  const empty = reduce(createState("pickup"), { type: "tasks-loaded", task: null, empty: true });
  assert.equal(empty.taskId, "");
  assert.equal(empty.syncHeadline, "لا مهمة معينة من خادم التطوير");
  const unassigned = reduce({ ...createState("pickup"), taskId: "" }, { type: "scan-code", code: "DM-P-2048", hold: true });
  assert.equal(unassigned.sync.some((item) => item.taskId === "DM-TASK-2048"), false);
  assert.equal(unassigned.dialog.title, "لا مهمة معينة");
  const delivery = reduce(createState("pickup"), { type: "sign-in", phone: "07801234567", code: "482196", device: true });
  assert.equal(delivery.mode, "delivery");
  assert.equal(delivery.offerId, "DM-OFFER-3101");
});

test("an empty manual barcode asks for a code instead of reporting it as not in the task", () => {
  const base = { ...createState("pickup"), shift: "active", screen: "UI-20" };
  const empty = reduce(base, { type: "scan-code", code: "   " });
  assert.equal(empty.screen, "UI-20");
  assert.equal(empty.scanNote, "empty");
  assert.match(render(empty), /أدخل رمز الطرد/);
  assert.doesNotMatch(render(empty), /غير موجود في المهمة/);
});

test("awaiting screens tell the tester where the counterparty is simulated", () => {
  for (const awaiting of ["offer", "pickup", "hub-in", "hub-out", "remit", "return"]) {
    const html = render({ ...createState("delivery"), shift: "active", awaiting, screen: "UI-15" });
    assert.match(html, /أدوات التطوير/, `hint missing for ${awaiting}`);
    assert.match(html, /محاكاة رد الخادم/, `hint missing for ${awaiting}`);
  }
  const idle = render({ ...createState("delivery"), shift: "active", awaiting: null, screen: "UI-01" });
  assert.doesNotMatch(idle, /محاكاة رد الخادم/);
});

test("the native bridge does not log plugin payloads such as decoded barcodes", () => {
  const config = JSON.parse(readFileSync(new URL("../capacitor.config.json", import.meta.url), "utf8"));
  assert.equal(config.loggingBehavior, "none");
});

test("a COD amount that does not match stops at the mismatch screen and is not sent as a collection", async () => {
  const { collectionReady } = await import("../www/src/reducer.js");
  const atCod = { ...createState("delivery"), shift: "active", screen: "UI-31", codExpected: 15000 };
  const short = reduce(atCod, { type: "cod-submit", amount: "12000" });
  assert.equal(short.screen, "UI-32");
  assert.equal(collectionReady(short), false);
  assert.equal(collectionReady(reduce(atCod, { type: "cod-submit", amount: "" })), false);
  assert.equal(collectionReady(reduce(atCod, { type: "cod-submit", amount: "15000" })), true);
  assert.match(render(short), /data-action="open-cod"/);
  const back = reduce(short, { type: "open-cod" });
  assert.equal(back.screen, "UI-31");
  assert.equal(back.codActual, 12000);
});

test("a server-confirmed delivery OTP is not asked for again after a restart or back", () => {
  const assigned = { ...createState("delivery"), shift: "active", offer: "confirmed", taskId: "DM-TASK-3101", stage: "delivery" };
  const task = { id: "DM-TASK-3101", version: 5, stage: "delivery", phase: "otp", parcels: [], codAmount: 15000 };
  const onOtp = reduce({ ...assigned, screen: "UI-30" }, { type: "tasks-loaded", task });
  assert.equal(onOtp.screen, "UI-31", "an OTP screen moves on to the amount once the server has the OTP");
  const reopened = reduce({ ...assigned, screen: "UI-01" }, { type: "tasks-loaded", task });
  assert.equal(reduce(reopened, { type: "open-offer" }).screen, "UI-31");
});
