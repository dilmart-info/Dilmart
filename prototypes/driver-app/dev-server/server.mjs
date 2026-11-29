/**
 * Development-only logistics simulation. Not a production contract.
 * Provisional DTO marker: contract "dilmart-driver-dev-api/1".
 * Bind 127.0.0.1 only. Synthetic fixtures only. Local JSON file, not a database.
 * Pickup responses omit customer, phone, and COD.
 * Real remit, COD settlement, custody finalization, and delivered stay rejected.
 * Simulation ledger outcomes are "simulated" and do not move a business balance.
 */
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CONTRACT = "dilmart-driver-dev-api/1";
const BLOCKED = new Set(["remit", "cod", "custody", "delivered"]);
const CODE = "482196";
const ACTORS = {
  "07701234567": { actor: "DM-DRV-021", role: "pickup" },
  "07801234567": { actor: "DM-DRV-022", role: "delivery" },
  "07901234567": { actor: "DM-DRV-023", role: "hybrid" },
};
const CLOSED = new Set(["closed", "sim-closed", "return-closed"]);

function parcel(id, label) {
  return { id, label, status: "expected" };
}

export function seedState() {
  return {
    sessions: {},
    replay: {},
    shifts: {},
    sim: {},
    events: [],
    offers: [
      { id: "DM-OFFER-2048", taskId: "DM-TASK-2048", role: "pickup", actor: null, status: "open", version: 1 },
      { id: "DM-OFFER-3101", taskId: "DM-TASK-3101", role: "delivery", actor: null, status: "open", version: 1 },
      { id: "DM-OFFER-4101", taskId: "DM-TASK-4101", role: "hybrid", actor: null, status: "open", version: 1 },
    ],
    tasks: [
      {
        id: "DM-TASK-2048", version: 1, role: "pickup", stage: "pickup", phase: "offered", assignee: null, status: "offered",
        merchant: "متجر الأفق", area: "الكرادة، بغداد",
        parcels: [parcel("DM-P-2048", "طرد تجريبي ١"), parcel("DM-P-2049", "طرد تجريبي ٢"), parcel("DM-P-2050", "طرد تجريبي ٣")],
        customer: { name: "مخفي عن الجمع", phone: "07700000000", area: "حي الجامعة، بغداد" }, codAmount: 15000,
      },
      {
        id: "DM-TASK-3101", version: 1, role: "delivery", stage: "delivery", phase: "offered", assignee: null, status: "offered",
        merchant: "مركز التوزيع", area: "بغداد",
        parcels: [parcel("DM-P-3101", "شحنة تجريبية")],
        customer: { name: "سارة كريم", phone: "07700000000", area: "حي الجامعة، بغداد" }, codAmount: 15000,
      },
      {
        id: "DM-TASK-4101", version: 1, role: "hybrid", stage: "pickup", phase: "offered", assignee: null, status: "offered",
        merchant: "متجر الأفق", area: "الكرادة، بغداد",
        parcels: [parcel("DM-P-4101", "طرد مختلط تجريبي")],
        customer: { name: "أحمد ناصر", phone: "07800000000", area: "زيونة، بغداد" }, codAmount: 22000,
      },
    ],
  };
}

function project(task) {
  const view = {
    id: task.id, version: task.version, role: task.role, stage: task.stage, phase: task.phase, status: task.status,
    merchant: task.merchant, area: task.area, assignee: task.assignee, proof: task.proof || null,
    parcels: task.parcels.map((item) => ({ ...item })),
  };
  if (task.stage !== "delivery" || task.role === "pickup") return view;
  return { ...view, customer: { ...task.customer }, codAmount: task.codAmount };
}

function capabilities(role) {
  if (role === "pickup") return ["shift", "pickup-scan", "offer", "hub", "sync"];
  if (role === "hybrid") return ["shift", "pickup-scan", "delivery-status", "offer", "hub", "sync"];
  return ["shift", "delivery-status", "offer", "sync"];
}

function loadState(file) {
  if (!file) return seedState();
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (!parsed || !Array.isArray(parsed.tasks) || !parsed.replay) return seedState();
    return parsed;
  } catch {
    return seedState();
  }
}

function saveState(file, state) {
  if (!file) return;
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, JSON.stringify(state));
  renameSync(temporary, file);
}

function allowed(task, transition) {
  const pickup = {
    assigned: ["arrive-merchant"],
    merchant: ["scan", "missing", "damaged", "partial", "pickup-complete"],
    partial: ["scan", "missing", "damaged", "pickup-complete"],
    "pickup-complete": ["hub-arrive"],
    hub: ["hub-inbound"],
    "hub-confirmed": ["close-task"],
  };
  const delivery = {
    assigned: ["customer-arrive", "fail-delivery"],
    arrived: ["otp", "fail-delivery"],
    otp: ["pod", "fail-delivery"],
    failed: ["return-authorize"],
    return: ["return-handover"],
  };
  const table = task.stage === "delivery" ? delivery : pickup;
  return (table[task.phase] || []).includes(transition);
}

export function createDevApi(options = {}) {
  const state = loadState(options.file);
  const persist = () => saveState(options.file, state);

  function note(actor, type, taskId, outcome) {
    state.events.push({ at: new Date().toISOString(), actor, type, taskId: taskId || null, outcome });
    if (state.events.length > 200) state.events.splice(0, state.events.length - 200);
  }

  function shiftFor(actor) {
    if (!state.shifts[actor]) state.shifts[actor] = { status: "off", version: 0 };
    return state.shifts[actor];
  }

  function ledger(actor) {
    if (!state.sim[actor]) {
      state.sim[actor] = { expected: 0, collected: 0, evidence: "none", custody: "none", discrepancy: 0, remittance: "none", receipt: null, earnings: 0 };
    }
    return state.sim[actor];
  }

  function obligations(actor) {
    const openTask = state.tasks.some((task) => task.assignee === actor && !CLOSED.has(task.phase));
    const row = state.sim[actor];
    // Simulated custody is an obligation from collection until a simulated receipt.
    const custody = Boolean(row && row.collected > 0 && row.remittance !== "simulated");
    return openTask || custody || Boolean(row && row.remittance === "pending" && !row.receipt);
  }

  function owned(session, taskId) {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task || task.assignee !== session.actor || task.role !== session.role) return null;
    return task;
  }

  function authenticate(header) {
    const match = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(header || "");
    return match ? state.sessions[match[1]] || null : null;
  }

  function reject(status, code, extra = {}) {
    return { status, payload: { contract: CONTRACT, outcome: "rejected", code, ...extra } };
  }

  function applyTransition(session, task, body) {
    if (BLOCKED.has(body.transition) || BLOCKED.has(body.status) || BLOCKED.has(body.kind)) return reject(422, "blocked");
    if (shiftFor(session.actor).status !== "active") return reject(422, "shift-required");
    const queuedScan = body.queued === true && (body.transition === "scan" || body.status === "scanned");
    const parcelOpen = task.parcels.some((row) => row.id === body.parcelId && row.status === "expected");
    if (body.expectedVersion !== task.version && !(queuedScan && parcelOpen)) return reject(409, "stale", { version: task.version });
    const transition = body.transition || (body.status === "scanned" ? "scan" : "");
    if (!allowed(task, transition)) return reject(422, "invalid", { phase: task.phase });
    if (transition === "scan" || transition === "missing" || transition === "damaged") {
      const item = task.parcels.find((row) => row.id === body.parcelId);
      if (!item) return reject(422, "invalid");
      if (item.status === "scanned" || item.status === transition) return reject(409, "duplicate", { version: task.version });
      item.status = transition === "scan" ? "scanned" : transition;
    } else if (transition === "partial") {
      const item = task.parcels.find((row) => row.status === "expected");
      if (!item) return reject(422, "invalid");
      item.status = "missing";
      task.phase = "partial";
    } else if (transition === "pickup-complete") {
      if (task.parcels.some((row) => row.status === "expected")) return reject(422, "obligations");
      task.phase = "pickup-complete";
    } else if (transition === "otp") {
      if (body.code !== CODE) return reject(422, "invalid");
      task.phase = "otp";
    } else if (transition === "pod") {
      task.phase = "pod";
      task.status = "pod";
      task.proof = "synthetic-pending";
    } else if (transition === "return-handover") {
      task.phase = "return-closed";
      task.status = "return-closed";
    } else {
      const phase = {
        "arrive-merchant": "merchant",
        "hub-arrive": "hub",
        "hub-inbound": "hub-inbound",
        "close-task": "closed",
        "customer-arrive": "arrived",
        "fail-delivery": "failed",
        "return-authorize": "return",
      }[transition];
      task.phase = phase;
      task.status = phase;
    }
    task.version += 1;
    note(session.actor, transition, task.id, "confirmed");
    return { status: 200, payload: { contract: CONTRACT, outcome: "confirmed", code: "confirmed", task: project(task), version: task.version, parcelId: body.parcelId || null } };
  }

  function dispatch(session, body) {
    if (BLOCKED.has(body.action)) return reject(422, "blocked");
    if (body.action === "assign" || body.action === "reject" || body.action === "expire") {
      const offer = state.offers.find((item) => item.id === body.offerId && item.role === session.role);
      if (!offer) return reject(404, "not-found");
      if (body.expectedVersion !== offer.version) return reject(409, "stale", { version: offer.version });
      if (body.action === "assign") {
        if (offer.status !== "pending" || offer.actor !== session.actor) return reject(422, "invalid");
        const task = state.tasks.find((item) => item.id === offer.taskId && item.role === session.role);
        if (!task || task.assignee) return reject(422, "invalid");
        offer.status = "assigned";
        task.assignee = session.actor;
        task.phase = "assigned";
        task.status = "assigned";
        task.version += 1;
      } else {
        offer.status = body.action === "reject" ? "rejected" : "expired";
      }
      offer.version += 1;
      note(session.actor, `dispatch-${body.action}`, offer.taskId, "confirmed");
      return { status: 200, payload: { contract: CONTRACT, outcome: "confirmed", offer, task: body.action === "assign" ? project(state.tasks.find((item) => item.id === offer.taskId)) : null } };
    }
    const task = owned(session, body.taskId);
    if (!task) return reject(404, "not-found");
    if (body.expectedVersion !== task.version) return reject(409, "stale", { version: task.version });
    if (body.action === "hub-confirm") {
      if (task.phase !== "hub-inbound") return reject(422, "invalid", { phase: task.phase });
      task.phase = "hub-confirmed";
      task.status = "hub-confirmed";
    } else if (body.action === "outbound") {
      if (session.role === "pickup" || task.phase !== "hub-confirmed") return reject(422, "invalid");
      task.stage = "delivery";
      task.phase = "assigned";
      task.status = "assigned";
    } else if (body.action === "sim-deliver") {
      if (task.phase !== "pod") return reject(422, "invalid", { phase: task.phase });
      task.phase = "sim-closed";
      task.status = "sim-closed";
      task.proof = "simulated";
    } else return reject(422, "invalid");
    task.version += 1;
    note(session.actor, body.action, task.id, "simulated");
    return { status: 200, payload: { contract: CONTRACT, outcome: "simulated", code: "simulated", task: project(task), version: task.version } };
  }

  function simulateFinance(session, body) {
    if (BLOCKED.has(body.action) || BLOCKED.has(body.kind) || body.action === "remit" || body.action === "delivered") return reject(422, "blocked");
    if (session.role === "pickup") return reject(422, "isolated");
    const row = ledger(session.actor);
    const amount = Number.isInteger(body.amount) ? body.amount : 0;
    if (body.action === "collect") {
      // The expected amount is the assigned task's, never the client's.
      const task = state.tasks.filter((item) => item.assignee === session.actor).pop();
      if (!task || task.codAmount == null) return reject(422, "no-task");
      row.expected = task.codAmount;
      row.collected = amount;
      row.discrepancy = task.codAmount - amount;
      row.evidence = "pending";
      row.earnings += 1500;
    } else if (body.action === "evidence") row.evidence = "pending";
    else if (body.action === "confirm-sim") row.custody = "simulated";
    else if (body.action === "discrepancy") row.discrepancy = amount;
    else if (body.action === "sim-remit") row.remittance = "pending";
    else if (body.action === "sim-receipt") {
      if (row.remittance !== "pending") return reject(422, "invalid");
      row.remittance = "simulated";
      row.receipt = `SIM-RCP-${session.actor}`;
    } else return reject(422, "invalid");
    note(session.actor, body.action, body.taskId || null, "simulated");
    return { status: 200, payload: { contract: CONTRACT, outcome: "simulated", code: "simulated", ledger: { ...row } } };
  }

  function handle(method, url, headers, raw) {
    if (headers["x-dev-simulate"] === "timeout") return { status: 503, payload: { contract: CONTRACT, outcome: "unavailable", code: "timeout" } };
    if (headers["x-dev-simulate"] === "reject") return reject(422, "rejected");
    if (headers["x-dev-simulate"] === "stale") return reject(409, "stale");
    const path = url.pathname;
    if (method === "POST" && path === "/dev/driver/session") {
      const body = JSON.parse(raw || "{}");
      const phone = String(body.phone || "").replace(/\s/g, "");
      const account = ACTORS[phone];
      if (body.code !== CODE || !account) return reject(401, "unauthorized");
      const token = `dev.${randomBytes(16).toString("hex")}`;
      state.sessions[token] = { token, actor: account.actor, role: account.role, phone };
      note(account.actor, "session", null, "confirmed");
      persist();
      return { status: 200, payload: { contract: CONTRACT, outcome: "confirmed", token, actor: account.actor, role: account.role, capabilities: capabilities(account.role) } };
    }
    const session = authenticate(headers.authorization);
    if (!session) return reject(401, "unauthorized");
    if (method === "GET" && path === "/dev/driver/session") {
      return { status: 200, payload: { contract: CONTRACT, actor: session.actor, role: session.role, capabilities: capabilities(session.role) } };
    }
    if (method === "GET" && path === "/dev/driver/shift") {
      return { status: 200, payload: { contract: CONTRACT, ...shiftFor(session.actor), obligations: obligations(session.actor) } };
    }
    if (method === "GET" && path === "/dev/driver/tasks") {
      const tasks = state.tasks.filter((task) => task.assignee === session.actor && task.role === session.role).map((task) => project(task));
      return { status: 200, payload: { contract: CONTRACT, tasks } };
    }
    if (method === "GET" && path === "/dev/driver/offers") {
      const offers = state.offers.filter((offer) => offer.role === session.role).map((offer) => ({ ...offer }));
      return { status: 200, payload: { contract: CONTRACT, offers } };
    }
    if (method === "GET" && path === "/dev/driver/sim") {
      const row = session.role === "pickup" ? { expected: 0, collected: 0, evidence: "none", custody: "none", discrepancy: 0, remittance: "none", receipt: null, earnings: 0, isolated: true } : { ...ledger(session.actor), isolated: false };
      return { status: 200, payload: { contract: CONTRACT, ledger: row } };
    }
    const taskMatch = path.match(/^\/dev\/driver\/tasks\/([A-Za-z0-9-]+)$/);
    if (method === "GET" && taskMatch) {
      const task = owned(session, taskMatch[1]);
      if (!task) return reject(404, "not-found");
      return { status: 200, payload: { contract: CONTRACT, task: project(task) } };
    }
    if (method !== "POST") return reject(404, "not-found");
    const key = headers["idempotency-key"];
    if (!key || key.length > 80) return reject(400, "idempotency-required");
    const digest = createHash("sha256").update(`${method}\n${path}\n${raw || ""}`).digest("hex");
    const replayKey = `${session.actor}:${method}:${path}:${key}`;
    const prior = state.replay[replayKey];
    if (prior) {
      if (prior.digest !== digest) return reject(409, "conflict");
      return { status: prior.status, payload: { ...prior.payload, outcome: prior.payload.outcome === "confirmed" ? "replayed" : prior.payload.outcome } };
    }
    let result;
    if (path === "/dev/driver/shift") {
      const body = JSON.parse(raw || "{}");
      const shift = shiftFor(session.actor);
      if (body.expectedVersion !== shift.version) result = reject(409, "stale", { version: shift.version });
      else if (body.action === "start") {
        shift.status = "active";
        shift.version += 1;
        result = { status: 200, payload: { contract: CONTRACT, outcome: "confirmed", shift: shift.status, version: shift.version } };
      } else if (body.action === "end") {
        if (obligations(session.actor)) result = reject(422, "obligations");
        else {
          shift.status = "off";
          shift.version += 1;
          result = { status: 200, payload: { contract: CONTRACT, outcome: "confirmed", shift: shift.status, version: shift.version } };
        }
      } else result = reject(422, "invalid");
    } else if (path === "/dev/driver/dispatch") {
      if (headers["x-dev-dispatch"] !== "1") result = reject(422, "dispatch-required");
      else result = dispatch(session, JSON.parse(raw || "{}"));
    } else if (path === "/dev/driver/sim") {
      result = simulateFinance(session, JSON.parse(raw || "{}"));
    } else if (taskMatch) result = reject(404, "not-found");
    else {
      const transitionMatch = path.match(/^\/dev\/driver\/tasks\/([A-Za-z0-9-]+)\/transition$/);
      const offerMatch = path.match(/^\/dev\/driver\/offers\/([A-Za-z0-9-]+)$/);
      if (transitionMatch) {
        const task = owned(session, transitionMatch[1]);
        result = task ? applyTransition(session, task, JSON.parse(raw || "{}")) : reject(404, "not-found");
      } else if (offerMatch) {
        const offer = state.offers.find((item) => item.id === offerMatch[1] && item.role === session.role);
        const body = JSON.parse(raw || "{}");
        if (!offer) result = reject(404, "not-found");
        else if (shiftFor(session.actor).status !== "active") result = reject(422, "shift-required");
        else if (body.expectedVersion !== offer.version) result = reject(409, "stale", { version: offer.version });
        else if (body.action === "accept" && offer.status === "open") {
          offer.status = "pending";
          offer.actor = session.actor;
          offer.version += 1;
          result = { status: 202, payload: { contract: CONTRACT, outcome: "pending", status: offer.status, version: offer.version, task: null } };
        } else if (body.action === "decline" && offer.status === "open") {
          offer.status = "declined";
          offer.version += 1;
          result = { status: 200, payload: { contract: CONTRACT, outcome: "confirmed", status: offer.status, version: offer.version } };
        } else result = reject(422, "invalid");
      } else if (path === "/dev/driver/sync") {
        const body = JSON.parse(raw || "{}");
        const operations = Array.isArray(body.operations) ? body.operations : [];
        const results = operations.map((operation) => {
          if (BLOCKED.has(operation.kind) || BLOCKED.has(operation.status) || BLOCKED.has(operation.transition)) {
            return { id: operation.id, outcome: "rejected", code: "blocked" };
          }
          if (!operation.taskId) return { id: operation.id, outcome: "rejected", code: "task-required" };
          const task = owned(session, operation.taskId);
          if (!task) return { id: operation.id, outcome: "rejected", code: "not-found" };
          const applied = applyTransition(session, task, { ...operation, queued: true, transition: operation.transition || (operation.status === "scanned" ? "scan" : operation.status) });
          return { id: operation.id, outcome: applied.payload.outcome, code: applied.payload.code, version: applied.payload.version || null, parcelId: operation.parcelId || null };
        });
        const confirmed = results.some((item) => item.outcome === "confirmed");
        result = { status: confirmed ? 200 : 422, payload: { contract: CONTRACT, outcome: confirmed ? "confirmed" : "rejected", results } };
      } else result = reject(404, "not-found");
    }
    const results = result.payload.results;
    const staleOnly = result.payload.code === "stale" || (Array.isArray(results) && results.length > 0 && results.every((item) => item.code === "stale"));
    if (!staleOnly) state.replay[replayKey] = { digest, status: result.status, payload: result.payload };
    note(session.actor, `${method} ${path}`, null, result.payload.outcome || result.payload.code);
    persist();
    return result;
  }

  return function app(request, response) {
    const headers = Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name.toLowerCase(), value]));
    response.setHeader("content-type", "application/json; charset=utf-8");
    response.setHeader("access-control-allow-origin", "https://localhost");
    response.setHeader("access-control-allow-headers", "authorization, content-type, idempotency-key, x-dev-simulate, x-dev-dispatch");
    response.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
    response.setHeader("cache-control", "no-store");
    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size < 16_384) chunks.push(chunk);
    });
    request.on("end", () => {
      if (size >= 16_384) {
        response.writeHead(400);
        response.end(JSON.stringify({ contract: CONTRACT, outcome: "rejected", code: "invalid" }));
        return;
      }
      let result;
      try {
        result = handle(request.method, new URL(request.url, "http://127.0.0.1"), headers, Buffer.concat(chunks).toString("utf8"));
      } catch {
        result = reject(400, "invalid");
      }
      response.writeHead(result.status);
      response.end(JSON.stringify(result.payload));
      process.stdout.write(`${request.method} ${new URL(request.url, "http://127.0.0.1").pathname} ${result.status}\n`);
    });
  };
}

export function listenDevApi(port = 8787, options = {}) {
  const server = createServer(createDevApi(options));
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = fileURLToPath(new URL("./data/state.json", import.meta.url));
  listenDevApi(8787, { file }).then(() => {
    process.stdout.write("dev-api listening on 127.0.0.1:8787\n");
  });
}
