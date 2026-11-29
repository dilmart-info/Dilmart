import { CATALOG } from "./catalog.js";
import { showsCustomer } from "./fixtures.js";

const IDENTITY = new Set(["UI-07", "UI-08", "UI-09", "UI-10", "UI-11", "DEV"]);
const STATUS = { expected: "متوقع", scanned: "ممسوح في المعاينة", missing: "غير جاهز", damaged: "تالف" };

function esc(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function iqd(value) {
  if (value == null) return "—";
  return `<bdi>${Number(value).toLocaleString("en-US")}</bdi> د.ع`;
}

function shownMoney(known, value) {
  if (!known || value == null) return "غير متاح";
  return iqd(value);
}

const CLOSED_PHASES = new Set(["closed", "return-closed", "sim-closed"]);

// A task is active only while assigned and not closed by the server or locally.
function activeTask(state) {
  return Boolean(state.taskId) && state.stage !== "done" && !CLOSED_PHASES.has(state.phase);
}

function parcelLine(state) {
  if (!activeTask(state)) return "لا مهمة معينة من خادم التطوير";
  const count = state.parcels.length;
  if (!count) return "لا طرود في المهمة";
  return state.mode === "delivery" ? `${count} شحنة في المهمة المعينة` : `${count} طرود في المهمة المعينة`;
}

function parcelProgress(state) {
  if (!activeTask(state) || !state.parcels.length) return "لا مهمة معينة";
  const done = state.parcels.filter((item) => item.status !== "expected").length;
  return `${done} / ${state.parcels.length}`;
}

function pendingBanner(state) {
  const pending = state.sync.filter((item) => item.status === "pending").length;
  if (!pending) return "";
  return banner("warning", "معلّق", "عمليات معلقة", `عدد العمليات غير المؤكدة: ${pending}`).replace(`: ${pending}`, `: <bdi>${pending}</bdi>`);
}

function banner(kind, mark, title, text) {
  return `<div class="banner ${kind}" role="status"><span class="mark">${esc(mark)}</span><div><strong>${esc(title)}</strong><span>${esc(text)}</span></div></div>`;
}

function button(label, action, kind = "primary") {
  return `<button class="${kind}" type="button" data-action="${action}">${esc(label)}</button>`;
}

function parcels(state) {
  return `<ul class="rows">${state.parcels.map((item) => `<li><bdi>${esc(item.id)}</bdi><span>${STATUS[item.status] || esc(item.status)}</span></li>`).join("")}</ul>`;
}

function nav(state) {
  if (IDENTITY.has(state.screen)) return "";
  const current = ["UI-43", "UI-44", "UI-45", "UI-46", "UI-49", "UI-53"].includes(state.screen) ? "profile"
    : ["UI-20", "UI-21"].includes(state.screen) ? "scan"
    : ["UI-06", "UI-34", "UI-35", "UI-36", "UI-37", "UI-50", "UI-31", "UI-32"].includes(state.screen) ? "cash"
    : ["UI-19", "UI-28", "UI-51", "UI-39"].includes(state.screen) ? "route" : "home";
  const items = [["home", "الرئيسية"], ["route", "المسار"], ["scan", "المسح"], ["cash", "العهدة"], ["profile", "حسابي"]];
  return `<nav class="tabbar" aria-label="التنقل السفلي">${items.map(([id, label]) => `<button type="button" data-nav="${id}" ${current === id ? 'aria-current="page"' : ""}>${TAB_ICON[id]}<span>${label}</span></button>`).join("")}</nav>`;
}

// Outline icons, decorative only: each tab keeps its visible text label.
const icon = (path) => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const TAB_ICON = {
  home: icon('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>'),
  route: icon('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  scan: icon('<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/>'),
  cash: icon('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><path d="M16 15h2"/>'),
  profile: icon('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
};

// Decisions whose counterparty (dispatch, merchant, hub, fund) is simulated in this
// development build. Testers are told where to answer for the counterparty.
const SIMULATED_COUNTERPARTY = new Set(["offer", "pickup", "hub-in", "hub-out", "remit", "return"]);

function devSlot(state) {
  if (!SIMULATED_COUNTERPARTY.has(state.awaiting)) return "";
  return `<p class="muted dev-hint">نسخة التطوير: رد الطرف الآخر يُحاكى من أدوات التطوير ← محاكاة رد الخادم.</p>`;
}

function page(state, title, lede, body) {
  const offline = state.offline ? banner("warning", "دون اتصال", "مؤشر المعاينة", "لا تُرسل العمليات إلى خادم.") : "";
  const error = state.error ? banner("danger", "تنبيه", "تعذر الإجراء", state.error) : "";
  const dialog = state.dialog ? `<div class="dialog-backdrop"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><h2 id="dialog-title">${esc(state.dialog.title)}</h2><p>${esc(state.dialog.text)}</p>${button("حسناً، هذه معاينة", "close-dialog")}</div></div>` : "";
  // The tab bar sits outside the scrolling content and is fixed to the screen bottom.
  const tabs = nav(state);
  return `<div class="stack${tabs ? " with-tabbar" : ""}">${offline}<p class="badge">نسخة تطوير تجريبية</p><h1>${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ""}${error}${body}${devSlot(state)}</div>${tabs}${dialog}`;
}

function modeLine(state) {
  if (state.mode === "delivery") return "توزيع";
  if (state.mode === "hybrid") return "جمع وتوزيع";
  return "جمع الطرود";
}

const views = {
  home(state) {
    const dark = state.screen === "UI-54";
    const left = state.syncHeadline || "لا مزامنة من خادم التطوير";
    const money = state.mode === "pickup"
      ? `<section class="card"><p class="eyebrow">دور الجمع</p><p>هذا الدور لا يعرض عهدة تحصيل.</p>${button("مراجعة إنهاء الوردية", "end-shift", "secondary")}</section>`
      : `<section class="card"><p class="eyebrow">محاكاة العهدة</p><p class="figure">${shownMoney(state.financeKnown, state.held)}</p><p class="lede">الأرباح المحاكاة: ${shownMoney(state.financeKnown, state.earnings)}</p>${button("مراجعة إنهاء الوردية", "end-shift", "secondary")}</section>`;
    return page(state, dark ? "<bdi>DilMart Driver</bdi>" : "صباح الخير، مندوب DilMart", dark ? `وردية ${modeLine(state)} نشطة` : "متصل • وردية نشطة", `
      <section class="metric"><p class="eyebrow">طرود المهمة</p><p class="figure"><bdi>${parcelProgress(state)}</bdi></p><p class="muted">${esc(left)}</p></section>
      <section class="card"><p class="lede">المهمة التالية</p><h2>${parcelLine(state)}</h2><p>${activeTask(state) ? esc(state.merchant) : "بانتظار التعيين"}</p><p class="muted">المسافة والوقت المتوقعان غير متاحين</p>${button(dark ? "عرض المهمة التالية" : "عرض المهمة", "open-offer")}</section>
      ${money}`);
  },
  offer(state) {
    return page(state, "عرض مهمة جديدة", modeLine(state), `
      <section class="card"><h2>${esc(state.merchant)}</h2><p class="lede">${parcelLine(state)}</p><p class="muted">المسافة والأجر غير متاحين من خادم التطوير</p><p class="muted">لا يتم التعيين قبل تأكيد الخادم</p><p class="muted"><bdi>${esc(state.offerId || "بانتظار التعيين")}</bdi></p></section>
      ${button("قبول المهمة", "accept-offer")}
      ${button("رفض العرض", "decline-offer", "secondary")}`);
  },
  pending(state) {
    return page(state, "جاري تأكيد التكليف", "تم إرسال طلب القبول", `
      ${banner("warning", "بانتظار", "بانتظار تأكيد الخادم", "لا تبدأ المهمة حتى يظهر التعيين المؤكد.")}
      <section class="card"><h2>${esc(state.merchant)}</h2><p>${modeLine(state)}</p></section>
      ${button("التحقق من حالة التكليف", "check-offer")}`);
  },
  expired() {
    return page(arguments[0], "انتهى عرض المهمة", "لم يتم تعيينك", `
      ${banner("warning", "منتهٍ", "العرض غير متاح", "ربما انتهت المهلة أو تم تعيين مندوب آخر.")}
      ${button("العودة إلى المهام", "home")}`);
  },
  signin(state) {
    return page(state, "أهلاً بك", "حساب المندوب المعتمد", `
      <div class="brand"><strong><bdi>DilMart</bdi></strong><span>DRIVER DEV</span></div>
      <form id="sign-in" class="stack">
        <label>رقم الهاتف<input name="phone" inputmode="numeric" autocomplete="username" value="${esc(state.draftPhone)}" placeholder="07XX XXX XXXX"></label>
        <label>رمز الدخول<input name="code" type="password" autocomplete="current-password" inputmode="numeric" placeholder="••••••"></label>
        <button class="primary" type="submit">تسجيل الدخول</button>
      </form>
      ${button("تحتاج مساعدة؟ تواصل مع مسؤول التشغيل", "help", "secondary")}
      ${button("أدوات التطوير", "dev", "secondary")}`);
  },
  verify() {
    return page(arguments[0], "التحقق من الدخول", "رمز التحقق لحماية حسابك", `
      <form id="verify" class="stack card">
        <h2>أدخل رمز التحقق</h2>
        <p>تم إرسال الرمز إلى رقمك المسجل داخل المعاينة</p>
        <label>رمز من 6 أرقام<input name="otp" inputmode="numeric" autocomplete="one-time-code" placeholder="- - - - - -"></label>
        <p class="muted">إعادة الإرسال غير متاحة في نسخة التطوير</p>
        <button class="primary" type="submit">تحقق</button>
      </form>`);
  },
  device(state) {
    const status = state.device === "approved" ? banner("success", "معتمد", "جهاز معتمد داخل المعاينة", "لم يُسجل جهاز حقيقي.")
      : state.device === "denied" ? banner("danger", "مرفوض", "تم رفض الجهاز في المعاينة", "لا تبدأ الوردية قبل اعتماد الجهاز.")
      : state.device === "pending" ? banner("warning", "بانتظار", "جهاز جديد", "يحتاج هذا الجهاز إلى موافقة مسؤول التشغيل.") : "";
    return page(state, "تسجيل الجهاز", "تأمين الوصول إلى حساب المندوب", `
      ${status}
      <section class="card"><h2>الجهاز</h2><p><bdi>Android</bdi> • جهاز تطوير</p></section>
      <section class="card"><h2>الحساب</h2><p>مندوب ${modeLine(state)}</p><p class="muted"><bdi>${esc(state.actor)}</bdi></p></section>
      ${button(state.device === "approved" ? "متابعة إلى الصلاحيات" : "إرسال طلب تسجيل الجهاز", "device-request")}
      ${button("أدوات التطوير", "dev", "secondary")}
      <p class="muted">لا تبدأ الوردية قبل اعتماد الجهاز.</p>`);
  },
  permissions() {
    return page(arguments[0], "تهيئة صلاحيات العمل", "قبل بدء أول وردية", `
      <section class="card"><h2>الموقع</h2><p class="muted">يستخدم أثناء الوردية فقط لتنسيق المسار</p></section>
      <section class="card"><h2>الكاميرا</h2><p class="muted">لمسح رموز الطرود</p></section>
      <section class="card"><h2>الإشعارات</h2><p class="muted">لعرض المهام وتحديثات التشغيل</p></section>
      ${button("متابعة إعداد الصلاحيات", "permissions-allow")}
      <p class="muted">تطبيق أندرويد يطلب إذن الجهاز. المعاينة في المتصفح تبقى محلية.</p>`);
  },
  location() {
    return page(arguments[0], "الموقع غير متاح", "لا يمكن بدء الوردية", `
      ${banner("danger", "مرفوض", "صلاحية الموقع مطلوبة", "لم يبدأ التتبع ولم تتغير حالة الدوام.")}
      ${button("فتح إعدادات الموقع", "fake-settings")}
      ${button("العودة دون بدء الوردية", "go-off-shift", "secondary")}`);
  },
  off(state) {
    return page(state, "أنت خارج الدوام", "التتبع متوقف", `
      <section class="card"><h2>جاهز لوردية جديدة؟</h2><p>الدور المعتمد: ${modeLine(state)}</p><p class="muted">المركبة غير مسجلة لدى خادم التطوير</p>${button("بدء الوردية", "start-readiness")}</section>
      <section class="card"><p class="eyebrow">آخر وردية</p><p>لا إحصاء وردية من خادم التطوير</p></section>`);
  },
  ready(state) {
    const located = state.location === "allowed" || state.location === "override";
    const blocked = !located || state.device !== "approved";
    const locationLabel = state.location === "allowed" ? "قراءة جهاز" : state.location === "override" ? "تجاوز تطوير، ليست قراءة جهاز" : "غير متاح";
    return page(state, "بدء الوردية", "التحقق من الجاهزية", `
      <section class="card"><h2>الجهاز</h2><p>${state.device === "approved" ? "معتمد في المعاينة" : "غير معتمد"}</p></section>
      <section class="card"><h2>الموقع</h2><p>${locationLabel}</p></section>
      <section class="card"><h2>المركبة</h2><p>غير مسجلة لدى خادم التطوير</p></section>
      <section class="card"><h2>الاتصال</h2><p>${state.offline ? "غير متصل" : "مؤشر متصل داخل المعاينة"}</p></section>
      <button class="primary" type="button" data-action="confirm-shift" ${blocked ? "disabled" : ""}>تأكيد بدء الوردية</button>`);
  },
  end(state) {
    return page(state, "إنهاء الوردية", "مراجعة قبل الإنهاء", `
      ${pendingBanner(state)}
      <section class="card"><h2>الطرود بحوزتك</h2>${activeTask(state) ? parcels(state) : "<p>لا طرود بحوزتك حسب خادم التطوير.</p>"}</section>
      <section class="card"><h2>العهدة</h2><p>${state.mode === "pickup" ? "دور الجمع لا يعرض عهدة تحصيل." : shownMoney(state.financeKnown, state.held)}</p></section>
      ${button("طلب إنهاء الوردية", "review-open")}`);
  },
  route(state) {
    return page(state, "مسار جمع الطرود", "المحطة التالية مصرح بها داخل المعاينة", `
      <section class="card"><h2>${esc(state.merchant)}</h2><p>${esc(state.area)}</p><p class="muted">المسافة غير متاحة</p>${button("الملاحة إلى المحطة", "navigate")}${button("وصلت إلى التاجر", "arrive-merchant", "secondary")}</section>`);
  },
  arrival(state) {
    return page(state, "وصلت إلى التاجر", esc(state.merchant), `
      <section class="card"><p>${esc(state.area)}</p><p class="muted">دليل الوصول محلي وليس إحداثيات جهاز.</p>${button("عرض الطرود", "open-pickup")}${button("الإبلاغ عن طرد تالف", "damaged", "secondary")}</section>`);
  },
  manifest(state) {
    return page(state, "استلام الطرود", "قائمة التاجر داخل المعاينة", `
      <section class="card">${parcels(state)}${button("مسح رمز الطرد", "open-scanner")}${button("تسجيل استلام جزئي", "partial", "secondary")}${button("تأكيد التسليم بين الطرفين", "handover", "secondary")}</section>`);
  },
  scanner(state) {
    const note = state.scanNote === "server" ? banner("success", "ممسوح", "أكد خادم التطوير الرمز", "الحيازة لا تنتقل قبل تأكيد الطرفين.")
      : state.scanNote === "ok" ? banner("success", "ممسوح", "سُجل الرمز داخل المعاينة", "هذا المسار المحلي لا يؤكد خادماً.")
      : state.scanNote === "pending" ? banner("warning", "بانتظار", "الرمز محفوظ بانتظار الخادم", "لم يُعتمد المسح قبل رد خادم التطوير.")
      : state.scanNote === "empty" ? banner("warning", "فارغ", "أدخل رمز الطرد", "لم يُرسل شيء لأن خانة الرمز فارغة.") : "";
    const codes = state.parcels.map((item) => `<bdi>${esc(item.id)}</bdi>`).join(" · ");
    return page(state, "مسح رمز الطرد", "رموز تجريبية فقط", `
      ${note}
      <section class="scanner" aria-label="منطقة الماسح"><p>المسح يستخدم كاميرا الجهاز عند تشغيل التطبيق. الرموز المتوقعة: ${codes}</p></section>
      ${button("مسح بالكاميرا", "scan-live")}
      <form id="manual-barcode" class="stack card">
        <label>إدخال الرمز يدوياً<input name="barcode" autocomplete="off" placeholder="DM-P-0000"></label>
        <button class="secondary" type="submit">اعتماد الإدخال</button>
      </form>`);
  },
  "scan-error"(state) {
    const reason = state.scanNote === "duplicate" ? "الرمز مكرر ولم يُسجل مرة ثانية." : state.scanNote === "denied" ? "صلاحية الكاميرا مرفوضة." : "الرمز غير موجود في المهمة التجريبية.";
    return page(state, "تعذر اعتماد الرمز", "لم تتغير الحيازة", `
      ${banner("danger", "مرفوض", "الرمز غير معتمد", reason)}
      ${button("العودة إلى القائمة", "open-pickup")}
      ${button("فتح إعدادات التطبيق", "fake-settings", "secondary")}`);
  },
  partial(state) {
    return page(state, "استلام جزئي", "الكمية الفعلية أقل من المتوقع", `
      ${banner("warning", "جزئي", "بقي طرد غير جاهز", "لم يُغلق الاستلام ولن يُخترع طرد.")}
      <section class="card">${parcels(state)}</section>
      ${button("متابعة التأكيد بالموجود", "handover")}`);
  },
  handover(state) {
    return page(state, "تأكيد استلام الطرود", "بانتظار إقرار الطرفين", `
      ${banner("warning", "بانتظار", "لم تنتقل الحيازة", "المسح وحده لا يغير العهدة.")}
      <section class="card">${parcels(state)}</section>`);
  },
  "hub-arrival"(state) {
    return page(state, "الوصول إلى المركز", "اسم المركز غير وارد من خادم التطوير", `
      <section class="card"><p>الطرود الواردة ما زالت بحوزة المعاينة حتى إقرار المركز.</p>${parcels(state)}${button("بدء تسليم المركز", "hub-scan")}</section>`);
  },
  "hub-scan"(state) {
    return page(state, "تسليم الطرود للمركز", "مطابقة الوارد", `
      <section class="card">${parcels(state)}${button("مراجعة التسليم", "hub-review")}</section>`);
  },
  "hub-confirm"(state) {
    return page(state, "تأكيد التسليم للمركز", "بانتظار إقرار المركز", `
      ${banner("warning", "بانتظار", "لم يُغلق الاستلام", "لا يبدأ التوزيع تلقائياً.")}
      <section class="card">${parcels(state)}${button("إغلاق المهمة التجريبية", "close-task", "secondary")}</section>`);
  },
  outbound(state) {
    const hidden = state.mode === "pickup";
    return page(state, "استلام الشحنات للتوزيع", hidden ? "غير متاح لدور الجمع" : "بيان صادر تجريبي", hidden
      ? `<section class="card"><p>مندوب الجمع لا يستلم شحنات توزيع ولا يرى مبلغ التحصيل.</p>${button("إغلاق المهمة التجريبية", "close-task", "secondary")}</section>`
      : `<section class="card"><p>المبلغ المتوقع يظهر كبيان فقط: ${shownMoney((state.sealedCod ?? state.codExpected) != null, state.sealedCod ?? state.codExpected)}</p>${button("مراجعة الاستلام", "outbound-review")}</section>`);
  },
  "outbound-review"(state) {
    return page(state, "مراجعة استلام الشحنات", "إقرار مزدوج داخل المعاينة", `
      ${banner("warning", "بانتظار", "لم تُسلَّم الشحنة", "التأكيد الفعلي يأتي من رد الخادم التجريبي.")}
      <section class="card">${parcels(state)}</section>`);
  },
  "delivery-route"(state) {
    if (!showsCustomer(state)) {
      return page(state, "مسار التوزيع", "البيانات غير متاحة", `<section class="card"><p>عنوان الزبون وهاتفه ومبلغ التحصيل مخفية قبل إقرار استلام التوزيع، ومخفية نهائياً عن دور الجمع.</p></section>`);
    }
    return page(state, "مسار التوزيع", esc(state.customer.area), `
      <section class="card"><h2>${esc(state.customer.name)}</h2><p class="muted">الهاتف <bdi>${esc(state.customer.phone)}</bdi></p><p>المبلغ المتوقع: ${shownMoney(state.codExpected != null, state.codExpected)}</p>${button("الملاحة إلى المحطة", "navigate")}${button("وصلت إلى الوجهة", "customer-arrive", "secondary")}</section>`);
  },
  customer(state) {
    return page(state, "الوصول إلى وجهة التسليم", esc(state.customer?.name || ""), `
      <section class="card"><p>${esc(state.customer?.area || "")}</p>${button("فتح مهمة التسليم", "delivery-detail")}${button("تعذر التسليم", "fail-delivery", "secondary")}</section>`);
  },
  delivery(state) {
    return page(state, "تسليم الشحنة", esc(state.customer?.name || "بدون زبون"), `
      <section class="card">${parcels(state)}<p>المبلغ المتوقع: ${shownMoney(state.codExpected != null, state.codExpected)}</p>${button("التحقق من التسليم", "open-otp")}${button("تعذر التسليم", "fail-delivery", "secondary")}</section>`);
  },
  otp() {
    return page(arguments[0], "التحقق من التسليم", "رمز يملكه الخادم في المنتج", `
      <form id="otp" class="card stack"><p>أدخل الرمز التجريبي. لا يُحفظ الرمز بعد الإرسال.</p><label>رمز التسليم<input name="otp" inputmode="numeric" autocomplete="one-time-code"></label><button class="primary" type="submit">متابعة</button></form>`);
  },
  cod(state) {
    return page(state, "تسجيل المبلغ المستلم", "المبلغ الفعلي دليل، والمتوقع ثابت", `
      ${state.awaiting === "delivery" ? banner("warning", "بانتظار", "المبلغ مسجّل محلياً", "لن يُعد التحصيل مؤكداً قبل رد الخادم التجريبي.") : ""}
      <form id="cod" class="card stack"><p>المتوقع: ${shownMoney(state.codExpected != null, state.codExpected)}</p><label>المبلغ المستلم<input name="amount" inputmode="numeric" value="${state.codActual ?? ""}"></label><button class="primary" type="submit">تسجيل المبلغ</button></form>`);
  },
  "cod-diff"(state) {
    return page(state, "فرق في مبلغ التحصيل", "يُحفظ المبلغ الفعلي كما أُدخل", `
      ${banner("warning", "فرق", "المبلغ لا يطابق المتوقع", "لا يُحصّل المبلغ مرة ثانية من هذه الشاشة.")}
      <section class="card"><p>المستلم ${shownMoney(state.codActual != null, state.codActual)} والمتوقع ${shownMoney(state.codExpected != null, state.codExpected)}.</p><p class="muted">لم يُرسل التحصيل ولم يُغلق التسليم.</p>${button("تعديل المبلغ", "open-cod")}${button("تعذر التسليم", "fail-delivery", "secondary")}</section>`);
  },
  delivered(state) {
    return page(state, "تم التسليم", "نتيجة تجريبية غير معتمدة محاسبياً", `
      ${banner("success", "محاكاة", "أُغلق التسليم داخل المعاينة", "هذا ليس إيصالاً من خادم إنتاج.")}
      <section class="card"><p>العهدة المحاكاة: ${shownMoney(state.financeKnown, state.held)}</p>${button("عرض العهدة", "cash")}</section>`);
  },
  cash(state) {
    if (state.mode === "pickup") {
      return page(state, "العهدة والأرباح", "غير متاحة لهذا الدور", `<section class="card"><p>دور الجمع لا يعرض عهدة تحصيل.</p></section>`);
    }
    return page(state, "العهدة والأرباح", "محاكاة منفصلة عن أي تسوية", `
      <section class="metric"><p class="eyebrow">عهدة محاكاة</p><p class="figure">${shownMoney(state.financeKnown, state.held)}</p></section>
      <section class="card"><p>أرباح محاكاة: ${shownMoney(state.financeKnown, state.earnings)}</p><p class="muted">هذه الأرقام ليست رصيداً مؤكداً ولا تسوية.</p>${button("تسليم العهدة", "remit")}${button("سجل العهدة", "ledger", "secondary")}${button("أرباحي", "earnings", "secondary")}</section>`);
  },
  remit(state) {
    return page(state, "تسليم العهدة", "طلب تحويل إلى صندوق تجريبي", `
      <section class="card"><p>المبلغ المعد للتسليم: ${shownMoney(state.financeKnown, state.held)}</p><p class="muted">لا يوجد صندوق إنتاجي. الطلب الحقيقي يبقى مرفوضاً.</p>${button("إرسال طلب التسليم", "remit-submit")}</section>`);
  },
  "remit-pending"(state) {
    return page(state, "بانتظار تأكيد الصندوق", "الرصيد لم يتغير بعد", `
      ${banner("warning", "بانتظار", "الطلب معلّق", "المبلغ ما زال ضمن العهدة حتى الإقرار.")}
      <section class="card"><p>العهدة الحالية: ${shownMoney(state.financeKnown, state.held)}</p><p>المعلّق: ${shownMoney(state.financeKnown, state.pendingRemit)}</p></section>`);
  },
  receipt(state) {
    return page(state, "إيصال تسليم العهدة", "إيصال تجريبي", `
      ${banner("success", "محاكاة", "صدر إيصال داخل المعاينة", "ليس مستنداً مالياً معتمداً.")}
      <section class="card"><p>المرجع <bdi>${esc(state.receipt || "غير متاح")}</bdi></p><p>العهدة المتبقية: ${shownMoney(state.financeKnown, state.held)}</p></section>`);
  },
  earnings(state) {
    return page(state, "أرباحي", "منفصلة عن العهدة النقدية", `
      <section class="card"><p class="figure">${shownMoney(state.financeKnown, state.earnings)}</p><p class="muted">لا يوجد تحويل مصرفي ولا سجل دفع إنتاجي.</p></section>`);
  },
  ledger(state) {
    return page(state, "سجل العهدة النقدية", "مؤكد داخل المعاينة مقابل معلّق", `
      <ul class="rows"><li>عهدة محاكاة<span>${shownMoney(state.financeKnown, state.held)}</span></li><li>طلب تسليم معلّق<span>${shownMoney(state.financeKnown, state.pendingRemit)}</span></li><li>آخر إيصال<span><bdi>${esc(state.receipt || "غير متاح")}</bdi></span></li></ul>`);
  },
  failed() {
    return page(arguments[0], "تعذر التسليم", "الطرود تبقى بالحيازة", `
      ${banner("danger", "متعذر", "لم يُسلَّم الطرد", "السبب التجريبي: الزبون غير متواجد. لا يتغير المخزون.")}
      ${button("فتح مهمة الإرجاع", "return-task")}`);
  },
  return(state) {
    const task = state.returnTask || { id: "غير متاح", merchant: state.merchant || "غير متاح", parcel: state.parcels[0]?.id || "غير متاح" };
    return page(state, "مهمة إرجاع", "تكليف عكسي تجريبي", `
      <section class="card"><p>المرجع <bdi>${esc(task.id)}</bdi></p><p>${esc(task.merchant)}</p><p class="muted"><bdi>${esc(task.parcel)}</bdi></p>${button("الملاحة إلى المحطة", "navigate")}${button("تسليم المرتجع", "return-handover", "secondary")}</section>`);
  },
  "return-hand"(state) {
    return page(state, "تسليم المرتجع", "بانتظار إقرار التاجر", `
      ${banner("warning", "بانتظار", "المندوب لا يعيد التخزين", "انتقال الحيازة ينتظر رد الخادم التجريبي.")}
      <section class="card">${parcels(state)}</section>`);
  },
  sync(state) {
    const rows = state.sync.length ? state.sync : [{ id: "—", label: "لا عمليات معلّقة", status: "empty" }];
    return page(state, "مركز المزامنة", state.offline ? "الاتصال متوقف في المعاينة" : "الاتصال ظاهر داخل المعاينة", `
      <ul class="rows">${rows.map((item) => `<li><bdi>${esc(item.id)}</bdi> ${esc(item.label)}<span>${esc(item.status)}</span></li>`).join("")}</ul>
      ${button("التحقق من عملية معلقة", "sync-check")}`);
  },
  uncertain() {
    return page(arguments[0], "التحقق من عملية معلقة", "ابحث عن النتيجة قبل إعادة الإرسال", `
      ${banner("warning", "غير محسوم", "نفس المفتاح لا يُعاد إرساله الآن", "المعاينة لا تتصل بخادم.")}
      ${button("عرض المعالجة المقيدة", "recovery", "secondary")}`);
  },
  blocked() {
    return page(arguments[0], "تحتاج العملية إلى معالجة", "لا يوجد مسح للبيانات", `
      ${banner("danger", "موقوف", "الاستعادة مقيدة", "لا تُحذف الأدلة المعلقة من هذه الشاشة.")}`);
  },
  profile(state) {
    return page(state, "حسابي", "بيانات المندوب المعتمد", `
      <section class="card"><h2>مندوب <bdi>DilMart</bdi></h2><p><bdi>${esc(state.actor)}</bdi></p><p class="lede">الدور: ${modeLine(state)}</p></section>
      ${button("المركبة والمستندات", "vehicle", "secondary")}
      ${button("الإشعارات", "notifications", "secondary")}
      ${button("مركز المساعدة", "support", "secondary")}
      ${button("سجل المهام", "task-history", "secondary")}
      ${button("الإعدادات", "settings", "secondary")}`);
  },
  vehicle() {
    return page(arguments[0], "المركبة والمستندات", "العرض لا يمنح صلاحية", `<section class="card"><p>المركبة والمستندات غير مسجلة لدى خادم التطوير.</p></section>`);
  },
  notes() {
    return page(arguments[0], "الإشعارات", "تنبيهات غير ملزمة", `<section class="card"><p>لا توجد إشعارات جهاز. افتح المهمة من الشاشة لتحديث البيانات التجريبية.</p></section>`);
  },
  support() {
    return page(arguments[0], "مركز المساعدة", "مرجع ارتباط آمن", `
      <section class="card"><p>لا مرجع دعم من خادم التطوير.</p>${button("الإبلاغ عن طارئ", "safety")}</section>`);
  },
  damage() {
    return page(arguments[0], "الإبلاغ عن طرد تالف", "الدليل لا يغيّر الحيازة", `<section class="card"><p>يُحفظ وصف تجريبي: غلاف مفتوح. الطرد يبقى بالحيازة.</p></section>${button("العودة إلى الطرود", "open-pickup", "secondary")}`);
  },
  safety() {
    return page(arguments[0], "الإبلاغ عن طارئ", "إيقاف آمن", `
      ${banner("danger", "طارئ", "أوقِف الحركة", "لا تُجرى مكالمة من هذه النسخة. اطلب المساعدة من خارج التطبيق إذا لزم.")}`);
  },
  history(state) {
    const rows = state.taskId
      ? `<li><bdi>${esc(state.taskId)}</bdi><span>${esc(state.merchant)}</span></li>${state.parcels.map((item) => `<li><bdi>${esc(item.id)}</bdi><span>${esc(item.status)}</span></li>`).join("")}`
      : "<li>لا سجل من خادم التطوير</li>";
    return page(state, "سجل المهام", "ما أرسله خادم التطوير فقط", `<ul class="rows">${rows}</ul>`);
  },
  nav(state) {
    const place = showsCustomer(state) ? state.customer.area : state.area;
    const fix = state.location === "allowed" && state.position
      ? `<p>قراءة جهاز: <bdi>${Number(state.position.lat).toFixed(5)}, ${Number(state.position.lng).toFixed(5)}</bdi></p>`
      : `<p class="muted">${state.location === "override" ? "تجاوز تطوير، وليست قراءة جهاز." : "لا قراءة جهاز."}</p>`;
    return page(state, "الملاحة إلى المحطة", "عرض داخلي بلا خدمة خرائط", `
      <section class="card"><p>الوجهة التجريبية: ${esc(place)}</p>${fix}<p class="muted">الوقت المتوقع غير محسوم ولا تُرسل الإحداثيات.</p>${button("تحديث موقع الجهاز", "read-fix", "secondary")}</section>`);
  },
  gps() {
    return page(arguments[0], "تعذر تحديث الموقع", "الموقع قديم أو غير معروف", `
      ${banner("warning", "قديم", "لا يُسند عمل جديد آلياً", "آخر قراءة: غير متاحة في المعاينة.")}
      ${button("العودة", "back", "secondary")}`);
  },
  settings(state) {
    return page(state, "الإعدادات", "اللغة والمظهر والصلاحيات", `
      <section class="card"><p>اللغة: العربية</p><p>المظهر: ${state.theme === "dark" ? "داكن" : "فاتح"}</p>${button("مظهر فاتح", "theme-light", "secondary")}${button("مظهر داكن", "theme-dark", "secondary")}${button("أدوات التطوير", "dev", "secondary")}</section>`);
  },
};

export function render(state) {
  if (state.screen === "DEV") return devScreen(state);
  const row = CATALOG.find((item) => item[0] === state.screen);
  const view = views[row?.[3]] || views.home;
  return view(state);
}

function devScreen(state) {
  const scenarios = ["pickup", "delivery", "hybrid", "offline", "permission-denied", "failed-delivery", "partial-pickup", "return", "cash", "blocked-shift"];
  return page(state, "أدوات التطوير", "هذه الأدوات خاصة بنسخة التطوير", `
    <section class="card stack">${scenarios.map((id) => `<button class="secondary" type="button" data-scenario="${id}">${esc(id)}</button>`).join("")}
    ${button("اعتماد الجهاز", "device-approve", "secondary")}
    ${button("رفض الجهاز", "device-deny", "secondary")}
    ${button("تجاوز الموقع للتطوير", "location-allow", "secondary")}
    ${button("محاكاة تعذر تحديث الموقع", "gps-stale", "secondary")}
    ${button("محاكاة رفض الموقع", "location-deny", "secondary")}
    ${button("تبديل مؤشر الاتصال", "offline-toggle", "secondary")}
    ${button("تعيين العرض", "dispatch-assign", "secondary")}
    ${button("رفض التعيين", "dispatch-reject", "secondary")}
    ${button("إنهاء العرض", "dispatch-expire", "secondary")}
    ${button("تأكيد المركز", "dispatch-hub", "secondary")}
    ${button("تعيين صادر", "dispatch-outbound", "secondary")}
    ${button("تأكيد التسليم التجريبي", "dispatch-deliver", "secondary")}
    ${button("تحصيل تجريبي", "sim-collect", "secondary")}
    ${button("إغلاق الوردية", "shift-end", "secondary")}
    ${button("مزامنة العمليات المسموحة", "local-sync", "secondary")}
    ${button("إرسال تسوية يرفضها الخادم", "sync-blocked", "secondary")}
    ${button("إشعار مهمة تجريبي", "notify-task", "secondary")}
    <ul class="rows">${state.sync.length ? state.sync.map((item) => `<li><bdi>${esc(item.id)}</bdi><span>${esc(item.status)}</span></li>`).join("") : "<li>لا عمليات معلّقة</li>"}</ul>
    <p class="muted">${esc(state.syncHeadline || "لم تُحمَّل المهام من خادم التطوير")}</p>
    ${button("محاكاة رد الخادم", "server-confirm")}
    ${button("إعادة المعاينة", "reset", "secondary")}
    <p class="muted">الرموز التجريبية: <bdi>DM-P-2048</bdi> <bdi>DM-P-2049</bdi> <bdi>DM-P-2050</bdi></p></section>`);
}

export function screenTitle(id) {
  return CATALOG.find((row) => row[0] === id)?.[4] || id;
}
