import { devDispatch, devOffer, devOffers, devSession, devShift, devSim, devSync, devTasks, devTransition, shiftEndKey } from "./dev-api.js";
import { createState } from "./fixtures.js";
import { collectionReady, reduce } from "./reducer.js";
import { render } from "./render.js";
import {
  clearStore,
  currentFix,
  enqueueLocal,
  listenForBack,
  listenForNotice,
  onDevice,
  openDeviceSettings,
  postTaskNotice,
  readSecret,
  readStore,
  recordBarcode,
  rememberActor,
  scanBarcode,
  watchNetwork,
  writeSecret,
  writeStore,
} from "./native.js";

const app = document.querySelector("#app");
const TOKEN_KEY = "dilmart.driver.dev.token";
let state = createState("pickup");
let persist = false;
let sessionToken = null;

history.replaceState({ screen: state.screen }, "", "#UI-07");

function paint() {
  app.dataset.theme = state.theme;
  app.dataset.screen = state.screen;
  app.dir = "rtl";
  app.innerHTML = render(state);
}

function apply(action, fromPop = false) {
  const previous = state.screen;
  state = reduce(state, action);
  if (!fromPop && state.screen !== previous) {
    history.pushState({ screen: state.screen }, "", `#${state.screen}`);
  }
  paint();
  if (persist && onDevice() && action.type !== "restore") writeStore(state).catch(() => {});
}

function allowedOps() {
  return state.sync.filter((item) => item.status === "pending" && item.kind !== "remit" && item.kind !== "cod" && item.kind !== "custody");
}

async function loadTasks() {
  if (!sessionToken) return;
  apply({ type: "api-loading", text: "جارٍ تحميل المهام من خادم التطوير" });
  const result = await devTasks(sessionToken);
  const raw = JSON.stringify(result.payload || {});
  if (state.mode === "pickup" && (raw.includes("07700000000") || raw.includes("codAmount") || raw.includes("سارة"))) {
    apply({ type: "api-notice", title: "عزل الدور غير محفوظ", text: "أُوقف التحميل لأن الاستجابة احتوت بيانات ممنوعة على دور الجمع." });
    return;
  }
  const tasks = result.status === 200 && result.payload && Array.isArray(result.payload.tasks) ? result.payload.tasks : null;
  const task = tasks ? tasks[0] || null : null;
  apply({ type: "tasks-loaded", task, empty: Array.isArray(tasks) && tasks.length === 0 });
}

async function loadOffers() {
  if (!sessionToken) return;
  const result = await devOffers(sessionToken);
  const offers = result.status === 200 && result.payload && Array.isArray(result.payload.offers) ? result.payload.offers : [];
  const offer = offers.find((item) => item.status === "pending") || offers.find((item) => item.status === "open") || null;
  if (offer) apply({ type: "offers-loaded", offer });
}

async function openSession(phone, code) {
  apply({ type: "api-loading", text: "جارٍ فتح جلسة التطوير" });
  const result = await devSession(phone, code);
  if (result.status === 200 && result.payload && result.payload.token) {
    sessionToken = result.payload.token;
    await writeSecret(TOKEN_KEY, sessionToken);
    await loadOffers();
    await loadTasks();
    return;
  }
  const unavailable = !result.payload || result.payload.code === "timeout" || result.payload.code === "unavailable";
  apply({
    type: "api-notice",
    title: unavailable ? "خادم التطوير غير متاح" : "رفض الخادم",
    text: unavailable ? "لم تُفتح جلسة التطوير. أعد المحاولة عند اتصال الحلقة المحلية." : "لم تُقبل الجلسة التجريبية.",
  });
}

async function sendOps(operations, key) {
  apply({ type: "api-loading", text: "جارٍ إرسال العمليات المسموحة" });
  const result = await devSync(sessionToken, operations, key);
  const results = result.payload && result.payload.results;
  if (!results) {
    apply({
      type: "api-notice",
      title: result.payload && result.payload.code === "timeout" ? "انتهت مهلة الطلب" : "تعذر المزامنة",
      text: "بقيت العمليات معلّقة. لم يُسجل تأكيد.",
    });
    return;
  }
  apply({ type: "sync-result", results });
  if (results.some((row) => row.code === "stale" || row.code === "duplicate")) await loadTasks();
}

async function flushPending() {
  if (state.awaiting === "remit" || state.awaiting === "delivery" || state.pendingRemit > 0) {
    apply({ type: "local-sync" });
    return;
  }
  const operations = allowedOps().map((item) => ({
    id: item.id,
    kind: item.kind || "scan",
    parcelId: item.parcelId || "",
    status: "scanned",
    taskId: item.taskId || state.taskId || "",
    expectedVersion: state.taskVersion || 1,
  })).filter((item) => item.parcelId && item.taskId);
  if (!operations.length) {
    if (allowedOps().length) apply({ type: "api-notice", title: "لا مهمة معينة", text: "لم يُرسل الطلب لأن الخادم لم يعين مهمة." });
    return;
  }
  if (!sessionToken || state.offline) {
    apply({ type: "api-notice", title: "بانتظار الاتصال", text: "العمليات المسموحة تبقى معلّقة. لم يُسجل تأكيد." });
    return;
  }
  const key = operations.length === 1 && operations[0].kind === "scan"
    ? `scan-${operations[0].parcelId}`
    : `sync-${operations.map((item) => item.id).join(".")}`.slice(0, 80);
  await sendOps(operations, key);
}

async function confirmShiftWithServer() {
  if (state.location !== "allowed" || state.device !== "approved") {
    apply({ type: "confirm-shift" });
    return;
  }
  if (!sessionToken || state.offline) {
    apply({ type: "api-notice", title: "خادم التطوير غير متاح", text: "لم تبدأ الوردية لأن التأكيد لم يصل." });
    return;
  }
  apply({ type: "api-loading", text: "جارٍ تأكيد الوردية" });
  const result = await devShift(sessionToken, { action: "start", expectedVersion: state.shiftVersion || 0 }, `shift-${state.shiftVersion || 0}`);
  const outcome = result.payload && result.payload.outcome;
  if (outcome === "confirmed" || outcome === "replayed") {
    apply({ type: "confirm-shift", server: true, shiftVersion: result.payload.version });
    await loadTasks();
    return;
  }
  const stale = result.payload && result.payload.code === "stale";
  apply({
    type: "api-notice",
    title: stale ? "المهمة لم تعد حديثة" : result.status === 0 ? "خادم التطوير غير متاح" : "رفض الخادم",
    text: "لم تبدأ الوردية. لا يوجد تأكيد.",
  });
}

async function publishScan(code, stored) {
  const duplicate = stored === "duplicate";
  apply({ type: "scan-code", code, stored, hold: !duplicate });
  if (!code || duplicate || state.screen === "UI-21") return;
  if (!state.taskId) return;
  await enqueueLocal({ id: `scan-${code}`, kind: "scan", payload: code }).catch(() => {});
  if (!sessionToken || state.offline) return;
  await sendOps([{
    id: `scan-${code}`,
    kind: "scan",
    parcelId: code,
    status: "scanned",
    taskId: state.taskId,
    expectedVersion: state.taskVersion || 1,
  }], `scan-${code}`);
}

async function rejectBlocked() {
  if (!onDevice() || !sessionToken || state.offline) {
    apply({ type: "sync-result", results: [{ id: "remit-demo", outcome: "rejected", code: "blocked" }] });
    return;
  }
  await sendOps([{
    id: "remit-demo",
    kind: "remit",
    parcelId: "DM-P-2048",
    status: "remit",
    taskId: state.taskId || "",
    expectedVersion: state.taskVersion || 1,
  }], "remit-demo");
}

async function acceptOfferWithServer() {
  if (state.offline || !sessionToken) {
    apply({ type: "api-notice", title: "العرض يحتاج اتصالاً", text: "لم يُرسل القبول." });
    return;
  }
  apply({ type: "api-loading", text: "جارٍ إرسال قبول العرض" });
  const result = await devOffer(sessionToken, state.offerId, { action: "accept", expectedVersion: state.offerVersion || 1 }, `offer-accept-${state.offerVersion || 1}`);
  const outcome = result.payload && result.payload.outcome;
  if (result.status === 202 || outcome === "pending" || outcome === "replayed") {
    apply({ type: "accept-offer", version: result.payload.version });
    await loadTasks();
    return;
  }
  apply({ type: "api-notice", title: result.status === 0 ? "خادم التطوير غير متاح" : "رفض الخادم", text: "لم يُقبل العرض ولم يُعيَّن." });
}

const TRANSITION_ACTION = {
  "arrive-merchant": "arrive-merchant",
  partial: "partial",
  handover: "handover",
  "pickup-complete": "handover",
  "close-task": "close-task",
  "hub-arrive": "hub-arrive",
  "hub-inbound": "hub-scan",
  "customer-arrive": "customer-arrive",
  "fail-delivery": "fail-delivery",
  "return-authorize": "return-task",
  "return-handover": "return-handover",
  damaged: "damaged",
  otp: "otp-submit",
  pod: "pod-confirmed",
};

async function runTransition(transition, extra = {}) {
  if (!sessionToken || state.offline) {
    apply({ type: "api-notice", title: "خادم التطوير غير متاح", text: "لم يُرسل الطلب ولم يُسجل تأكيد." });
    return;
  }
  if (!state.taskId) {
    apply({ type: "api-notice", title: "لا مهمة معينة", text: "لا يُرسل الطلب دون هوية مهمة من الخادم." });
    return;
  }
  apply({ type: "api-loading", text: "جارٍ إرسال العملية إلى خادم التطوير" });
  const result = await devTransition(sessionToken, state.taskId, {
    transition,
    expectedVersion: state.taskVersion || 1,
    ...extra,
  }, `${transition}-${state.taskVersion || 0}-${extra.parcelId || extra.code || "op"}`);
  const outcome = result.payload && result.payload.outcome;
  if (outcome === "confirmed" || outcome === "replayed") {
    if (result.payload.task) apply({ type: "tasks-loaded", task: result.payload.task });
    const type = TRANSITION_ACTION[transition];
    if (type) apply({ type, server: true, code: extra.code });
    return;
  }
  const code = result.payload && result.payload.code;
  apply({
    type: "api-notice",
    title: code === "obligations" ? "التزامات مفتوحة" : code === "stale" ? "المهمة لم تعد حديثة" : "رفض الخادم",
    text: "لم يُعتمد الطلب على خادم التطوير.",
  });
}

async function runDispatch(actionName) {
  if (!sessionToken || state.offline) {
    apply({ type: "api-notice", title: "خادم التطوير غير متاح", text: "لم يُرسل قرار التطوير." });
    return;
  }
  const offerAction = actionName === "assign" || actionName === "reject" || actionName === "expire";
  if (offerAction && !state.offerId) {
    apply({ type: "api-notice", title: "لا عرض", text: "لا يوجد عرض تطوير لإرسال القرار." });
    return;
  }
  if (!offerAction && !state.taskId) {
    apply({ type: "api-notice", title: "لا مهمة معينة", text: "لا يُرسل القرار دون هوية مهمة من الخادم." });
    return;
  }
  const body = offerAction
    ? { action: actionName, offerId: state.offerId, expectedVersion: state.offerVersion || 1 }
    : { action: actionName, taskId: state.taskId, expectedVersion: state.taskVersion || 1 };
  const result = await devDispatch(sessionToken, body, `dispatch-${actionName}-${body.expectedVersion}`);
  const outcome = result.payload && result.payload.outcome;
  if (outcome !== "confirmed" && outcome !== "replayed" && outcome !== "simulated") {
    apply({ type: "api-notice", title: "رفض الخادم", text: "لم يُعتمد قرار التطوير." });
    return;
  }
  if (result.payload.offer) apply({ type: "offers-loaded", offer: result.payload.offer });
  if (result.payload.task) apply({ type: "tasks-loaded", task: result.payload.task });
  if (actionName === "assign" || actionName === "hub-confirm" || actionName === "outbound") apply({ type: "server-confirm" });
  if (actionName === "reject") apply({ type: "decline-offer" });
  if (actionName === "expire") apply({ type: "expire-offer" });
  if (actionName === "sim-deliver") {
    apply({ type: "api-notice", title: "تسليم تجريبي", text: "سجل خادم التطوير محاكاة تسليم. ليست حالة تسليم إنتاجية." });
  }
}

async function closeShift() {
  if (!sessionToken || state.offline) {
    apply({ type: "api-notice", title: "خادم التطوير غير متاح", text: "لم يُغلق الدوام ولم يُسجل تأكيد." });
    return;
  }
  const result = await devShift(sessionToken, { action: "end", expectedVersion: state.shiftVersion || 0 }, shiftEndKey(state.shiftVersion, state.shiftEndAttempt));
  const outcome = result.payload && result.payload.outcome;
  if (outcome === "confirmed" || outcome === "replayed") {
    apply({ type: "shift-closed", shiftVersion: result.payload.version });
    return;
  }
  if (result.payload && result.payload.code === "obligations") {
    apply({ type: "review-open", server: true });
    return;
  }
  apply({ type: "api-notice", title: "رفض الخادم", text: "لم تُغلق الوردية." });
}

async function submitCollection(amount) {
  const result = await devSim(sessionToken, { action: "collect", amount }, `sim-collect-${state.taskVersion || 0}`);
  if (!result.payload || result.payload.outcome !== "simulated") {
    apply({ type: "api-notice", title: "رفض الخادم", text: "لم تُقبل المحاكاة المالية." });
    return;
  }
  const ledger = result.payload.ledger || {};
  apply({ type: "finance-simulated", collected: ledger.collected, earnings: ledger.earnings, remittance: ledger.remittance, receipt: ledger.receipt });
  await runTransition("pod");
}

async function simulateLedger(action, key) {
  const result = await devSim(sessionToken, { action }, key);
  if (!result.payload || result.payload.outcome !== "simulated") {
    apply({ type: "api-notice", title: "رفض الخادم", text: "لم تُقبل المحاكاة المالية." });
    return false;
  }
  const ledger = result.payload.ledger || {};
  apply({ type: "finance-simulated", collected: ledger.collected, earnings: ledger.earnings, remittance: ledger.remittance, receipt: ledger.receipt });
  return true;
}

// Simulated remittance request: the server marks it pending; custody stays held.
async function requestRemittance() {
  if (await simulateLedger("sim-remit", `sim-remit-${state.receipt || "open"}`)) apply({ type: "remit-submit" });
}

// The development fund's acknowledgment, issued by the server simulation only.
async function acknowledgeRemittance() {
  if (await simulateLedger("sim-receipt", `sim-receipt-${state.pendingRemit || 0}`)) apply({ type: "receipt-simulated", server: true });
}

async function confirmDevelopment() {
  if (state.awaiting === "remit" || state.screen === "UI-35") {
    await acknowledgeRemittance();
    return;
  }
  if (state.screen === "UI-31" || state.screen === "UI-32") {
    apply({ type: "api-notice", title: "لا تُحسم العهدة محلياً", text: "تأكيد التطوير لا يغلق التحصيل ولا التسليم الإنتاجي." });
    return;
  }
  if (state.awaiting === "offer") {
    await runDispatch("assign");
    return;
  }
  if (state.screen === "UI-18" || state.awaiting === "pickup") {
    await runTransition("hub-arrive");
    return;
  }
  if (state.awaiting === "hub-in") {
    await runDispatch("hub-confirm");
    return;
  }
  if (state.awaiting === "hub-out") {
    await runDispatch("outbound");
    return;
  }
  apply({ type: "api-notice", title: "لا قرار معلّق", text: "لا يوجد قرار تطوير ينتظر التأكيد." });
}

async function collectSimulation() {
  if (!sessionToken || state.offline) {
    apply({ type: "api-notice", title: "خادم التطوير غير متاح", text: "لم يُسجل تحصيل تجريبي." });
    return;
  }
  const result = await devSim(sessionToken, { action: "collect", amount: state.codExpected || 0 }, `sim-collect-${state.taskVersion || 0}`);
  if (result.payload && result.payload.outcome === "simulated") {
    const ledger = result.payload.ledger || {};
    apply({
      type: "finance-simulated",
      collected: ledger.collected,
      earnings: ledger.earnings,
      remittance: ledger.remittance,
      receipt: ledger.receipt,
    });
    return;
  }
  apply({
    type: "api-notice",
    title: result.payload && result.payload.code === "isolated" ? "عزل الدور" : "رفض الخادم",
    text: "لم يُقبل التحصيل التجريبي، وبقيت أوامر التسوية الحقيقية مرفوضة.",
  });
}

window.addEventListener("popstate", () => apply({ type: "back" }, true));

// The Android WebView shrinks when the on-screen keyboard opens. Hide the fixed tab
// bar only while the keyboard is open; closing the keyboard does not blur the input.
const KEYBOARD_MIN_PX = 150;
let fullHeight = window.innerHeight;
window.addEventListener("resize", () => {
  fullHeight = Math.max(fullHeight, window.innerHeight);
  document.body.classList.toggle("keyboard-open", window.innerHeight < fullHeight - KEYBOARD_MIN_PX);
});

app.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  if (event.target.id === "sign-in") apply({ type: "sign-in", phone: String(data.get("phone") || ""), code: String(data.get("code") || ""), device: onDevice() });
  if (event.target.id === "verify") {
    const code = String(data.get("otp") || "");
    apply({ type: "verify", code });
    if (onDevice() && state.screen === "UI-09") openSession(state.draftPhone, code).catch(() => {});
  }
  if (event.target.id === "otp") {
    const code = String(data.get("otp") || "");
    if (onDevice()) runTransition("otp", { code }).catch(() => {});
    else apply({ type: "otp-submit", code });
  }
  if (event.target.id === "cod") {
    // Validate locally first (records the actual amount, shows a mismatch), then
    // on device send the simulated collection and, only after it, the proof.
    apply({ type: "cod-submit", amount: String(data.get("amount") || "") });
    if (onDevice() && collectionReady(state)) submitCollection(state.codActual).catch(() => {});
  }
  if (event.target.id === "manual-barcode") {
    const code = String(data.get("barcode") || "").trim();
    if (!code) {
      apply({ type: "scan-code", code });
      return;
    }
    recordBarcode(code, state.taskId).then((row) => {
      if (onDevice()) {
        publishScan(code, row && row.result).catch(() => {});
        return;
      }
      apply({ type: "scan-code", code, stored: row && row.result });
    }).catch(() => {
      if (onDevice()) publishScan(code).catch(() => {});
      else apply({ type: "scan-code", code });
    });
  }
});

app.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("button") : null;
  if (!button || button.type === "submit") return;
  if (button.dataset.scenario) {
    apply({ type: "scenario", scenario: button.dataset.scenario });
    return;
  }
  if (button.dataset.nav) {
    apply({ type: "nav", id: button.dataset.nav });
    return;
  }
  const action = button.dataset.action;
  if (!action) return;
  if (action === "back") {
    if (state.history.length === 0) return;
    history.back();
    return;
  }
  if (action === "theme-light" || action === "theme-dark") {
    apply({ type: "theme", theme: action === "theme-dark" ? "dark" : "light" });
    return;
  }
  if (action === "scan-live") {
    scanBarcode().then(async (scan) => {
      if (scan.reason === "denied") {
        apply({ type: "camera-deny" });
        return;
      }
      if (!scan.code) return;
      const row = await recordBarcode(scan.code, state.taskId).catch(() => ({ result: "recorded" }));
      if (onDevice()) {
        await publishScan(scan.code, row && row.result);
        return;
      }
      apply({ type: "scan-code", code: scan.code, stored: row && row.result });
    }).catch(() => apply({ type: "scan-bad" }));
    return;
  }
  if (action === "fake-settings") {
    openDeviceSettings().then((opened) => {
      if (!opened) apply({ type: "fake-settings" });
    }).catch(() => apply({ type: "fake-settings" }));
    return;
  }
  if (action === "read-fix" || action === "permissions-allow" || action === "start-readiness") {
    if (!onDevice()) {
      apply({ type: action === "read-fix" ? "position" : action });
      return;
    }
    currentFix().then((fix) => {
      if (fix.status === "denied") {
        apply({ type: "location-deny" });
        return;
      }
      if (fix.status !== "ok") {
        if (state.location === "override" && action === "start-readiness") {
          apply({ type: "start-readiness" });
          return;
        }
        apply({ type: "gps-stale" });
        return;
      }
      apply({ type: "position", position: fix.position });
      if (action !== "read-fix") apply({ type: action });
    }).catch(() => apply({ type: "gps-stale" }));
    return;
  }
  if (action === "notify-task") {
    postTaskNotice().then((result) => {
      if (!result.posted) apply({ type: "help" });
    }).catch(() => apply({ type: "help" }));
    return;
  }
  if (action === "confirm-shift" && onDevice()) {
    confirmShiftWithServer().catch(() => {});
    return;
  }
  if (action === "accept-offer" && onDevice()) {
    acceptOfferWithServer().catch(() => {});
    return;
  }
  if (action === "decline-offer" && onDevice()) {
    devOffer(sessionToken, state.offerId, { action: "decline", expectedVersion: state.offerVersion || 1 }, `offer-decline-${state.offerVersion || 1}`).then((result) => {
      if (result.status === 200) {
        apply({ type: "offers-loaded", offer: { id: state.offerId, version: result.payload.version } });
        apply({ type: "decline-offer" });
        return;
      }
      apply({ type: "api-notice", title: "رفض الخادم", text: "لم يُرفض العرض." });
    }).catch(() => {});
    return;
  }
  if (action === "server-confirm" && onDevice()) {
    confirmDevelopment().catch(() => {});
    return;
  }
  if (action === "arrive-merchant" && onDevice()) {
    runTransition("arrive-merchant").catch(() => {});
    return;
  }
  if (action === "partial" && onDevice()) {
    runTransition("partial").catch(() => {});
    return;
  }
  if (action === "handover" && onDevice()) {
    runTransition("pickup-complete").catch(() => {});
    return;
  }
  if (action === "hub-scan" && onDevice()) {
    runTransition("hub-inbound").catch(() => {});
    return;
  }
  if (action === "customer-arrive" && onDevice()) {
    runTransition("customer-arrive").catch(() => {});
    return;
  }
  if (action === "fail-delivery" && onDevice()) {
    runTransition("fail-delivery").catch(() => {});
    return;
  }
  if (action === "return-task" && onDevice()) {
    runTransition("return-authorize").catch(() => {});
    return;
  }
  if (action === "return-handover" && onDevice()) {
    runTransition("return-handover").catch(() => {});
    return;
  }
  if (action === "damaged" && onDevice()) {
    const parcel = state.parcels.find((item) => item.status === "expected");
    runTransition("damaged", { parcelId: parcel ? parcel.id : "" }).catch(() => {});
    return;
  }
  if (action === "remit-submit" && onDevice()) {
    requestRemittance().catch(() => {});
    return;
  }
  if (action === "close-task" && onDevice()) {
    runTransition("close-task").catch(() => {});
    return;
  }
  if (action === "review-open" && onDevice()) {
    closeShift().catch(() => {});
    return;
  }
  if (action === "shift-end" && onDevice()) {
    closeShift().catch(() => {});
    return;
  }
  if (action === "dispatch-assign" && onDevice()) {
    runDispatch("assign").catch(() => {});
    return;
  }
  if (action === "dispatch-reject" && onDevice()) {
    runDispatch("reject").catch(() => {});
    return;
  }
  if (action === "dispatch-expire" && onDevice()) {
    runDispatch("expire").catch(() => {});
    return;
  }
  if (action === "dispatch-hub" && onDevice()) {
    runDispatch("hub-confirm").catch(() => {});
    return;
  }
  if (action === "dispatch-outbound" && onDevice()) {
    runDispatch("outbound").catch(() => {});
    return;
  }
  if (action === "dispatch-deliver" && onDevice()) {
    runDispatch("sim-deliver").catch(() => {});
    return;
  }
  if (action === "sim-collect" && onDevice()) {
    collectSimulation().catch(() => {});
    return;
  }
  if (action === "local-sync" && onDevice()) {
    flushPending().catch(() => {});
    return;
  }
  if (action === "sync-blocked") {
    rejectBlocked().catch(() => {});
    return;
  }
  if (action === "reset") {
    sessionToken = null;
    writeSecret(TOKEN_KEY, "").catch(() => {});
    clearStore().catch(() => {});
  }
  apply({ type: action === "home" ? "home" : action });
});

async function boot() {
  for (let attempt = 0; attempt < 20 && !onDevice(); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (onDevice()) {
    try {
      const saved = await readStore();
      if (saved) state = reduce(state, { type: "restore", state: saved });
      await rememberActor(state.actor);
      sessionToken = await readSecret(TOKEN_KEY);
      persist = true;
      if (sessionToken && !state.offline && allowedOps().length) await flushPending();
      if (sessionToken) await loadTasks();
    } catch {
      persist = false;
    }
    watchNetwork((online) => {
      apply({ type: "connectivity", online });
      if (online && sessionToken) flushPending().then(() => loadTasks()).catch(() => {});
    }).catch(() => {});
    listenForNotice(() => {
      if (state.shift === "active") apply({ type: "open-offer" });
    });
    listenForBack(() => {
      if (state.dialog) {
        apply({ type: "close-dialog" });
        return;
      }
      if (state.history.length > 0) apply({ type: "back" });
    }).catch(() => {});
  }
  history.replaceState({ screen: state.screen }, "", `#${state.screen}`);
  paint();
}

boot();
