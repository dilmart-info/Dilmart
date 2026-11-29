import { ACCOUNTS, CODE, SCENARIOS, createState } from "./fixtures.js";

function go(state, screen, extra = {}) {
  if (screen === state.screen) return { ...state, ...extra, error: "" };
  return { ...state, ...extra, error: "", history: state.history.concat(state.screen), screen };
}

// Where an assigned task resumes. The server-confirmed phase wins; the local
// stage is only a fallback when no phase has been received yet.
const ACTIVE_STAGE = { pickup: "UI-19", hub: "UI-23", delivery: "UI-28", return: "UI-39" };
const PHASE_SCREEN = {
  merchant: "UI-03", partial: "UI-03", "pickup-complete": "UI-23", hub: "UI-24",
  "hub-inbound": "UI-25", "hub-confirmed": "UI-26", arrived: "UI-29", otp: "UI-31", pod: "UI-33",
  failed: "UI-38", return: "UI-39", closed: null, "return-closed": null,
};

function resumeScreen(state) {
  if (state.offer !== "confirmed" || !state.taskId) return null;
  if (state.phase && state.phase in PHASE_SCREEN) return PHASE_SCREEN[state.phase];
  return ACTIVE_STAGE[state.stage] || null;
}

function home(state) {
  if (state.shift !== "active") return "UI-12";
  return state.theme === "dark" ? "UI-54" : "UI-01";
}

function dialog(state, title, text) {
  return { ...state, dialog: { title, text } };
}

function nextParcel(state, status) {
  const parcels = state.parcels.map((item) => ({ ...item }));
  const target = parcels.find((item) => item.status === "expected");
  if (target) target.status = status;
  return parcels;
}

export function reduce(state, action) {
  switch (action.type) {
    case "reset":
      return createState(action.scenario || state.scenario);
    case "restore": {
      const saved = action.state;
      if (!saved || saved.storeVersion !== 1 || !SCENARIOS[saved.scenario]) return state;
      const next = { ...createState(saved.scenario), ...saved, dialog: null, error: "" };
      // A coordinate from a previous run is not a current device reading, and the
      // permission may have been revoked meanwhile. Require a fresh one-shot fix.
      next.position = null;
      if (next.location === "allowed") next.location = "unknown";
      if (next.mode === "pickup") {
        next.customer = null;
        next.codExpected = null;
      }
      if (!Array.isArray(next.history)) next.history = [];
      return next;
    }
    case "connectivity":
      return { ...state, offline: action.online === false };
    case "position":
      return { ...state, position: action.position || null, location: action.position ? "allowed" : state.location };
    case "scenario":
      return createState(action.scenario);
    case "home":
      return go({ ...state, nav: "home" }, home(state));
    case "close-dialog":
      return { ...state, dialog: null };
    case "back": {
      if (state.history.length === 0) return { ...state, dialog: null };
      const screen = state.history[state.history.length - 1];
      return { ...state, dialog: null, history: state.history.slice(0, -1), screen, error: "" };
    }
    case "sign-in": {
      const phone = String(action.phone || "").replace(/\s/g, "");
      const mode = ACCOUNTS[phone];
      if (!mode || action.code !== CODE) {
        return { ...state, draftPhone: action.phone || "", error: "الهاتف أو الرمز غير مطابق للبيانات التجريبية." };
      }
      const base = action.device && mode !== state.mode ? { ...createState(mode), theme: state.theme } : state;
      return go(base, "UI-08", { draftPhone: phone });
    }
    case "verify":
      if (action.code !== CODE) return { ...state, error: "رمز التحقق غير مطابق." };
      return go(state, "UI-09");
    case "device-request":
      if (state.device === "approved") return go(state, "UI-10");
      if (state.device === "denied") return state;
      return { ...state, device: "pending", awaiting: "device" };
    case "device-approve":
      return { ...state, device: "approved", awaiting: null };
    case "device-deny":
      return go({ ...state, device: "denied", awaiting: null }, "UI-09");
    case "device-continue":
      return state.device === "approved" ? go(state, "UI-10") : state;
    case "permissions-allow":
      return go({ ...state, location: state.location === "allowed" ? "allowed" : "override", camera: "allowed" }, "UI-12");
    case "location-deny":
      return go({ ...state, location: "denied" }, "UI-11");
    case "location-allow":
      return go({ ...state, location: "override" }, state.screen === "UI-11" ? "UI-12" : state.screen);
    case "gps-stale":
      return go({ ...state, location: "stale" }, "UI-52");
    case "help":
      return dialog(state, "مساعدة المعاينة", "لا تُجرى مكالمة ولا يُفتح تطبيق خارجي.");
    case "api-notice":
      return dialog(state, action.title || "خادم التطوير", action.text || "لم يكتمل الطلب.");
    case "api-loading":
      return { ...state, syncHeadline: action.text || "جارٍ الاتصال بخادم التطوير" };
    case "fake-settings":
      return dialog(state, "إعدادات الموقع", "لم تُفتح إعدادات الجهاز. هذه معاينة محلية.");
    case "go-off-shift":
      return go(state, "UI-12");
    case "start-readiness":
      if (state.device !== "approved") return dialog(state, "الجهاز غير معتمد", "اعتماد الجهاز في هذه المعاينة شرط لبدء الوردية.");
      if (state.location === "denied") return go(state, "UI-11");
      if (state.location === "stale") return go(state, "UI-52");
      return go(state, "UI-13");
    case "confirm-shift": {
      const located = state.location === "allowed" || state.location === "override";
      if (!located || state.device !== "approved") return state;
      const override = state.location === "override";
      return go({ ...state, shift: "active", shiftVersion: action.shiftVersion || state.shiftVersion }, state.theme === "dark" ? "UI-54" : "UI-01", {
        dialog: {
          title: "بدأت الوردية",
          text: override
            ? "بدأت الوردية بتجاوز موقع للتطوير. هذه ليست قراءة جهاز."
            : action.server
              ? "أكد خادم التطوير بدء الوردية بعد قراءة موقع الجهاز."
              : "تم تسجيل الحالة محلياً فقط. لا يوجد تتبع على خادم.",
        },
      });
    }
    case "finance-simulated": {
      if (state.mode === "pickup") return dialog(state, "عزل الدور", "دور الجمع لا يعرض عهدة تحصيل.");
      const known = Number.isInteger(action.collected);
      // Custody follows the server ledger: held until a simulated receipt, and the
      // pending amount is the collected amount while the remittance is pending.
      const remitted = action.remittance === "simulated";
      return {
        ...state,
        financeKnown: known,
        held: known ? (remitted ? 0 : action.collected) : null,
        earnings: Number.isInteger(action.earnings) ? action.earnings : null,
        pendingRemit: known ? (action.remittance === "pending" ? action.collected : 0) : null,
        receipt: action.receipt || state.receipt,
        dialog: { title: "محاكاة مالية", text: "المبالغ محاكاة على خادم التطوير وليست تسوية مالية." },
      };
    }
    case "receipt-simulated":
      // Only the development server's simulated receipt closes the remittance.
      if (!action.server) return state;
      return go({ ...state, awaiting: null }, "UI-36");
    case "close-task":
      if (!action.server) return dialog(state, "بانتظار الخادم", "إغلاق المهمة ينتظر تأكيد خادم التطوير.");
      return go({ ...state, stage: "done" }, home(state));
    case "open-offer": {
      // A task the server already assigned resumes at its current stage instead of
      // re-showing the acceptance offer.
      const resume = resumeScreen(state);
      if (resume) return go(state, resume);
      if (state.offline) return dialog(state, "العرض يحتاج اتصالاً", "قبول العرض غير متاح أثناء مؤشر انقطاع المعاينة.");
      return go(state, "UI-02");
    }
    case "accept-offer":
      if (state.offline) return state;
      return go({ ...state, offer: "pending", awaiting: "offer", offerVersion: action.version || state.offerVersion }, "UI-15");
    case "decline-offer":
      return go({ ...state, offer: "declined" }, home(state));
    case "expire-offer":
      return go({ ...state, offer: "expired", awaiting: null }, "UI-16");
    case "check-offer":
      return dialog(state, "ما زال التكليف معلقاً", "لا يوجد تأكيد، ولن تبدأ مهمة استلام أو تسليم.");
    case "arrive-merchant":
      return go(state, "UI-17");
    case "open-pickup":
      return go(state, "UI-03");
    case "open-scanner":
      return go(state, "UI-20");
    case "scan-ok":
      return { ...state, parcels: nextParcel(state, "scanned"), camera: "allowed" };
    case "scan-bad":
      return go({ ...state, scanNote: "invalid" }, "UI-21");
    case "camera-deny":
      return dialog(go({ ...state, camera: "denied", scanNote: "denied" }, "UI-21"), "الكاميرا مرفوضة", "افتح إعدادات التطبيق ثم اسمح بالكاميرا. لم يُعتمد أي رمز.");
    case "scan-code": {
      const code = String(action.code || "").trim();
      const known = state.parcels.some((item) => item.id === code);
      // An empty entry is an input mistake, not a parcel outside the task.
      if (!code) return { ...state, scanNote: "empty" };
      if (!known) return go({ ...state, scanNote: "invalid" }, "UI-21");
      const already = state.parcels.some((item) => item.id === code && item.status === "scanned") || action.stored === "duplicate";
      if (already) return go({ ...state, scanNote: "duplicate" }, "UI-21");
      if (action.hold) {
        if (!state.taskId) return dialog(state, "لا مهمة معينة", "المسح يبقى دون إرسال لأن الخادم لم يعين مهمة.");
        const id = `scan-${code}`;
        const sync = state.sync.some((item) => item.id === id) ? state.sync : state.sync.concat({ id, label: `مسح ${code}`, status: "pending", kind: "scan", parcelId: code, taskId: state.taskId });
        return { ...state, camera: "allowed", scanNote: "pending", error: "", sync };
      }
      return {
        ...state,
        camera: "allowed",
        scanNote: "ok",
        error: "",
        parcels: state.parcels.map((item) => (item.id === code ? { ...item, status: "scanned" } : item)),
      };
    }
    case "offers-loaded": {
      const offer = action.offer;
      if (!offer) return state;
      return { ...state, offerId: offer.id, offerVersion: offer.version || state.offerVersion };
    }
    case "tasks-loaded": {
      const task = action.task;
      if (!task || !Array.isArray(task.parcels)) {
        if (action.empty) return { ...state, taskId: "", syncHeadline: "لا مهمة معينة من خادم التطوير" };
        return { ...state, syncHeadline: "تعذر تحميل المهام من خادم التطوير" };
      }
      const pickup = state.mode === "pickup";
      const loaded = {
        ...state,
        taskId: task.id,
        taskVersion: task.version || state.taskVersion,
        merchant: task.merchant || state.merchant,
        area: task.area || state.area,
        stage: task.stage || state.stage,
        phase: task.phase || state.phase || "",
        parcels: task.parcels.map((item) => ({ ...item })),
        customer: pickup ? null : task.customer || null,
        // A server task carries only server-released amounts; fixtures never fill in.
        codExpected: pickup ? null : task.codAmount ?? null,
        sealedCod: pickup ? null : task.codAmount ?? null,
        syncHeadline: "آخر مزامنة: مؤكدة من خادم التطوير",
      };
      // The server already holds the OTP: never ask for it again (it would be rejected).
      if (loaded.screen === "UI-30" && loaded.phase === "otp") return go(loaded, "UI-31");
      return loaded;
    }
    case "sync-result": {
      const results = Array.isArray(action.results) ? action.results : [];
      let parcels = state.parcels.map((item) => ({ ...item }));
      let taskVersion = state.taskVersion || 1;
      const sync = state.sync.map((item) => {
        const result = results.find((row) => row.id === item.id);
        if (!result) return item;
        if (result.outcome === "confirmed" || result.outcome === "replayed") {
          if (result.parcelId) parcels = parcels.map((parcelRow) => (parcelRow.id === result.parcelId ? { ...parcelRow, status: "scanned" } : parcelRow));
          if (result.version) taskVersion = result.version;
          return { ...item, status: "confirmed" };
        }
        return { ...item, status: "rejected" };
      });
      const rejected = results.find((row) => row.outcome === "rejected");
      const next = { ...state, parcels, taskVersion, sync, syncHeadline: rejected ? "رفض خادم التطوير" : "آخر مزامنة: مؤكدة من خادم التطوير" };
      if (!rejected) return { ...next, scanNote: results.length ? "server" : state.scanNote };
      if (rejected.code === "duplicate") return go({ ...next, scanNote: "duplicate" }, "UI-21");
      if (rejected.code === "blocked") return dialog(next, "لا تُحسم العهدة محلياً", "رفض خادم التطوير التسوية المالية وحيازة العهدة.");
      if (rejected.code === "stale") return dialog(next, "المهمة لم تعد حديثة", "أعِد التحميل قبل إعادة الإرسال. لم يُعتمد الطلب.");
      return dialog(go({ ...next, scanNote: "invalid" }, "UI-21"), "رفض الخادم", "لم يُعتمد الطلب على خادم التطوير.");
    }
    case "local-sync":
      if (state.awaiting === "remit" || state.awaiting === "delivery" || state.pendingRemit > 0) {
        return dialog(state, "لا تُحسم العهدة محلياً", "التسوية المالية تبقى معلقة حتى تأكيد مخول.");
      }
      return { ...state, sync: state.sync.map((item) => ({ ...item, status: "local-confirmed" })) };
    case "partial": {
      if (action.server) return go({ ...state, pickup: "partial" }, "UI-22");
      const parcels = state.parcels.map((item) => ({ ...item }));
      const missing = parcels.find((item) => item.status === "expected");
      if (missing) missing.status = "missing";
      return go({ ...state, parcels, pickup: "partial" }, "UI-22");
    }
    case "handover":
      return go({ ...state, awaiting: "pickup" }, "UI-18");
    case "hub-arrive":
      return go(state, "UI-23");
    case "hub-scan":
      return go(state, "UI-24");
    case "hub-review":
      return go({ ...state, awaiting: "hub-in" }, "UI-25");
    case "outbound":
      return go(state, "UI-26");
    case "outbound-review":
      return go({ ...state, awaiting: "hub-out" }, "UI-27");
    case "delivery-route":
      if (state.mode === "pickup") return dialog(state, "خارج دور الجمع", "مسار التوزيع وبيانات الزبون غير ظاهرة لمندوب الجمع.");
      return go(state, "UI-28");
    case "navigate":
      return go(state, "UI-51");
    case "customer-arrive":
      if (state.mode === "pickup" || !state.customer) return dialog(state, "لا توجد وجهة زبون", "دور الجمع لا يعرض عنوان الزبون أو هاتفه أو مبلغ التحصيل.");
      return go(state, "UI-29");
    case "delivery-detail":
      if (state.mode === "pickup" || !state.customer) return dialog(state, "لا توجد وجهة زبون", "دور الجمع لا يعرض عنوان الزبون أو هاتفه أو مبلغ التحصيل.");
      return go(state, "UI-04");
    case "open-otp":
      return go(state, "UI-30");
    case "otp-submit":
      if (action.code !== CODE) return { ...state, error: "رمز التسليم غير مطابق." };
      return go(state, "UI-31");
    case "pod-confirmed":
      // Only the development server's confirmation completes the synthetic delivery.
      if (!action.server) return state;
      return go({ ...state, awaiting: null, delivery: "confirmed-sim" }, "UI-33");
    case "cod-submit": {
      const digits = String(action.amount || "").replace(/[^\d]/g, "");
      const amount = Number(digits);
      if (!digits || !Number.isInteger(amount) || amount < 0) return { ...state, error: "أدخل مبلغاً صحيحاً بالدينار." };
      if (amount !== state.codExpected) return go({ ...state, codActual: amount }, "UI-32");
      return { ...state, codActual: amount, awaiting: "delivery", error: "" };
    }
    case "open-cod":
      // Re-enter the amount after a mismatch; the entered amount stays visible.
      return go({ ...state, error: "" }, "UI-31");
    case "fail-delivery":
      return go({ ...state, delivery: "failed" }, "UI-38");
    case "return-task":
      return go({ ...state, stage: "return" }, "UI-39");
    case "return-handover": {
      const handed = go({ ...state, awaiting: "return" }, "UI-40");
      // On device the transition is already server-confirmed; nothing is left to await.
      return action.server ? confirmServer(handed) : handed;
    }
    case "damaged":
      return go(state, "UI-47");
    case "safety":
      return go(state, "UI-48");
    case "cash":
      return go({ ...state, nav: "cash" }, "UI-06");
    case "remit":
      return go(state, "UI-34");
    case "remit-submit":
      if (state.held <= 0) return dialog(state, "لا توجد عهدة", "لا يوجد مبلغ محاكى لتسليمه.");
      return go({ ...state, pendingRemit: state.held, awaiting: "remit" }, "UI-35");
    case "earnings":
      return go(state, "UI-37");
    case "ledger":
      return go(state, "UI-50");
    case "sync":
      return go(state, "UI-05");
    case "sync-check":
      return go({ ...state, awaiting: "sync" }, "UI-41");
    case "recovery":
      return go(state, "UI-42");
    case "profile":
      return go({ ...state, nav: "profile" }, "UI-43");
    case "vehicle":
      return go(state, "UI-44");
    case "notifications":
      return go(state, "UI-45");
    case "support":
      return go(state, "UI-46");
    case "task-history":
      return go(state, "UI-49");
    case "settings":
      return go(state, "UI-53");
    case "end-shift":
      if (state.shift !== "active") return dialog(state, "لا توجد وردية", "ابدأ وردية المعاينة قبل مراجعة الإنهاء.");
      return go(state, "UI-14");
    case "shift-closed":
      return go({
        ...state,
        shift: "off",
        shiftVersion: action.shiftVersion || state.shiftVersion,
        dialog: { title: "أُغلقت الوردية", text: "أكد خادم التطوير إغلاق الوردية التجريبية. لا يوجد إغلاق إنتاجي." },
      }, "UI-12");
    case "review-open": {
      const attempt = (state.shiftEndAttempt || 0) + (action.server ? 1 : 0);
      return go(dialog({ ...state, shiftEndAttempt: attempt }, "الوردية ما زالت مفتوحة", "توجد مهام أو عهدة غير محسومة. لم يُغلق الدوام."), home(state));
    }
    case "theme": {
      const theme = action.theme === "dark" ? "dark" : "light";
      const screen = state.screen === "UI-01" || state.screen === "UI-54" ? (theme === "dark" ? "UI-54" : "UI-01") : state.screen;
      return { ...state, theme, screen };
    }
    case "offline-toggle":
      return { ...state, offline: !state.offline };
    case "nav":
      return go({ ...state, nav: action.id }, navScreen(state, action.id));
    case "server-confirm":
      return confirmServer(state);
    case "dev":
      return go(state, "DEV");
    default:
      return state;
  }
}

function navScreen(state, id) {
  if (id === "home") return home(state);
  if (id === "profile") return "UI-43";
  if (state.shift !== "active") return "UI-12";
  if (id === "route") {
    if (state.stage === "return" && state.returnTask) return "UI-39";
    if (state.mode === "delivery" || state.stage === "delivery") return "UI-28";
    return "UI-19";
  }
  if (id === "scan") return "UI-20";
  if (id === "cash") return "UI-06";
  return home(state);
}

function screenForAwaiting(state) {
  if (state.awaiting === "device") return "UI-09";
  if (state.awaiting === "offer") return "UI-15";
  if (state.awaiting === "pickup") return "UI-18";
  if (state.awaiting === "hub-in") return "UI-25";
  if (state.awaiting === "hub-out") return "UI-27";
  if (state.awaiting === "delivery") return state.codActual != null && state.codActual !== state.codExpected ? "UI-32" : "UI-31";
  if (state.awaiting === "remit") return "UI-35";
  if (state.awaiting === "return") return "UI-40";
  if (state.awaiting === "sync") return "UI-41";
  return state.screen;
}

function confirmServer(state) {
  const screen = state.screen === "DEV" ? screenForAwaiting(state) : state.screen;
  if (screen === "UI-09" && state.device === "pending") return { ...state, device: "approved", awaiting: null };
  if (screen === "UI-15") {
    const delivery = state.mode === "delivery";
    return go({ ...state, offer: "confirmed", awaiting: null, stage: delivery ? "delivery" : "pickup" }, delivery ? "UI-28" : "UI-19");
  }
  if (screen === "UI-18") return go({ ...state, pickup: "confirmed-sim", awaiting: null, stage: "hub" }, "UI-23");
  if (screen === "UI-25") return go({ ...state, hub: "inbound-sim", awaiting: null }, "UI-26");
  if (screen === "UI-27") {
    if (state.mode === "pickup") return go({ ...state, hub: "outbound-sim", awaiting: null, stage: "done" }, "UI-01");
    return go({
      ...state,
      hub: "outbound-sim",
      awaiting: null,
      stage: "delivery",
      customer: state.customer || state.sealedCustomer,
      codExpected: state.codExpected ?? state.sealedCod,
    }, "UI-28");
  }
    if (screen === "UI-31" || screen === "UI-32") {
    return go({ ...state, awaiting: null, delivery: "confirmed-sim" }, "UI-33");
  }
  if (screen === "UI-35") {
    return go({ ...state, awaiting: null }, "UI-36");
  }
  if (screen === "UI-40") {
    return go({ ...state, awaiting: null, returnTask: state.returnTask ? { ...state.returnTask, status: "handed-sim" } : null }, "UI-01");
  }
  if (screen === "UI-41") {
    if (state.scenario === "offline") return go({ ...state, awaiting: null }, "UI-42");
    return go({ ...state, awaiting: null, sync: state.sync.map((item) => ({ ...item, status: "confirmed-sim" })) }, "UI-05");
  }
  return dialog(state, "لا توجد عملية معلقة", "رد الخادم التجريبي لا يغيّر هذه الشاشة.");
}

// A collection may be sent to the development server only after a valid amount that
// matches the expected amount. A mismatch stays on its screen and is never finalized.
export function collectionReady(state) {
  return state.screen === "UI-31" && state.awaiting === "delivery" && !state.error
    && state.codActual != null && state.codActual === state.codExpected;
}

export function activeHome(state) {
  return home(state);
}
