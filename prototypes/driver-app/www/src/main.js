import { devOffer, devSession, devShift, devSync, devTasks } from "./dev-api.js";
import { ACTOR, createState } from "./fixtures.js";
import { reduce } from "./reducer.js";
import { render } from "./render.js";
import {
  clearStore,
  currentFix,
  enqueueLocal,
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
  const task = result.status === 200 && result.payload && Array.isArray(result.payload.tasks) ? result.payload.tasks[0] : null;
  apply({ type: "tasks-loaded", task });
}

async function openSession(phone, code) {
  apply({ type: "api-loading", text: "جارٍ فتح جلسة التطوير" });
  const result = await devSession(phone, code);
  if (result.status === 200 && result.payload && result.payload.token) {
    sessionToken = result.payload.token;
    await writeSecret(TOKEN_KEY, sessionToken);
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
    taskId: item.taskId || state.taskId || "DM-TASK-2048",
    expectedVersion: state.taskVersion || 1,
  })).filter((item) => item.parcelId);
  if (!operations.length) return;
  if (!sessionToken || state.offline) {
    apply({ type: "api-notice", title: "بانتظار الاتصال", text: "العمليات المسموحة تبقى معلّقة. لم يُسجل تأكيد." });
    return;
  }
  const key = `sync-${operations.map((item) => item.id).join(".")}`.slice(0, 80);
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
  await enqueueLocal({ id: `scan-${code}`, kind: "scan", payload: code }).catch(() => {});
  if (!sessionToken || state.offline) return;
  await sendOps([{
    id: `scan-${code}`,
    kind: "scan",
    parcelId: code,
    status: "scanned",
    taskId: state.taskId || "DM-TASK-2048",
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
    taskId: state.taskId || "DM-TASK-2048",
    expectedVersion: state.taskVersion || 1,
  }], "remit-demo");
}

async function acceptOfferWithServer() {
  if (state.offline || !sessionToken) {
    apply({ type: "api-notice", title: "العرض يحتاج اتصالاً", text: "لم يُرسل القبول." });
    return;
  }
  apply({ type: "api-loading", text: "جارٍ إرسال قبول العرض" });
  const result = await devOffer(sessionToken, "DM-OFFER-2048", { action: "accept", expectedVersion: 1 }, "offer-accept");
  const outcome = result.payload && result.payload.outcome;
  if (result.status === 202 || outcome === "pending" || outcome === "replayed") {
    apply({ type: "accept-offer" });
    return;
  }
  apply({ type: "api-notice", title: result.status === 0 ? "خادم التطوير غير متاح" : "رفض الخادم", text: "لم يُقبل العرض ولم يُعيَّن." });
}

window.addEventListener("popstate", () => apply({ type: "back" }, true));

app.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  if (event.target.id === "sign-in") apply({ type: "sign-in", phone: String(data.get("phone") || ""), code: String(data.get("code") || "") });
  if (event.target.id === "verify") {
    const code = String(data.get("otp") || "");
    apply({ type: "verify", code });
    if (onDevice() && state.screen === "UI-09") openSession(state.draftPhone, code).catch(() => {});
  }
  if (event.target.id === "otp") apply({ type: "otp-submit", code: String(data.get("otp") || "") });
  if (event.target.id === "cod") apply({ type: "cod-submit", amount: String(data.get("amount") || "") });
  if (event.target.id === "manual-barcode") {
    const code = String(data.get("barcode") || "").trim();
    recordBarcode(code).then((row) => {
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
      const row = await recordBarcode(scan.code).catch(() => ({ result: "recorded" }));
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
      await rememberActor(ACTOR);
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
  }
  history.replaceState({ screen: state.screen }, "", `#${state.screen}`);
  paint();
}

boot();
