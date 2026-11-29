/**
 * Development-only in-memory task API. Not a production contract.
 * Provisional DTO marker: contract "dilmart-driver-dev-api/1".
 * Bind 127.0.0.1 only. Synthetic fixtures only.
 * Pickup responses omit customer, phone, and COD.
 * Remit, COD settlement, and custody finalization are rejected.
 */
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const CONTRACT = "dilmart-driver-dev-api/1";
const BLOCKED = new Set(["remit", "cod", "custody", "delivered"]);
const PICKUP_PHONE = "07701234567";
const DELIVERY_PHONE = "07801234567";
const CODE = "482196";

function parcel(id, label) {
  return { id, label, status: "expected" };
}

function seed() {
  return {
    sessions: new Map(),
    replay: new Map(),
    shift: { pickup: { status: "off", version: 0 }, delivery: { status: "off", version: 0 } },
    tasks: [
      {
        id: "DM-TASK-2048",
        version: 1,
        role: "pickup",
        status: "assigned",
        merchant: "متجر الأفق",
        area: "الكرادة، بغداد",
        parcels: [parcel("DM-P-2048", "طرد تجريبي ١"), parcel("DM-P-2049", "طرد تجريبي ٢"), parcel("DM-P-2050", "طرد تجريبي ٣")],
        customer: { name: "مخفي عن الجمع", phone: "07700000000", area: "حي الجامعة، بغداد" },
        codAmount: 15000,
      },
      {
        id: "DM-TASK-3101",
        version: 1,
        role: "delivery",
        status: "assigned",
        merchant: "مركز التوزيع",
        area: "بغداد",
        parcels: [parcel("DM-P-3101", "شحنة تجريبية")],
        customer: { name: "سارة كريم", phone: "07700000000", area: "حي الجامعة، بغداد" },
        codAmount: 15000,
      },
    ],
    offers: [{ id: "DM-OFFER-2048", taskId: "DM-TASK-2048", role: "pickup", status: "open", version: 1 }],
  };
}

function project(task, role) {
  const view = {
    id: task.id,
    version: task.version,
    status: task.status,
    merchant: task.merchant,
    area: task.area,
    parcels: task.parcels.map((item) => ({ ...item })),
  };
  if (role === "pickup") return view;
  return { ...view, customer: { ...task.customer }, codAmount: task.codAmount };
}

function capabilities(role) {
  if (role === "pickup") return ["shift", "pickup-scan", "offer", "sync"];
  return ["shift", "delivery-status", "offer", "sync"];
}

export function createDevApi() {
  const state = seed();

  function sessionFor(token) {
    if (!token) return null;
    return state.sessions.get(token) || null;
  }

  function authenticate(header) {
    const match = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(header || "");
    return match ? sessionFor(match[1]) : null;
  }

  function hash(raw) {
    return createHash("sha256").update(raw).digest("hex");
  }

  function remember(key, digest, status, payload) {
    state.replay.set(key, { digest, status, payload });
  }

  function applyStatus(session, task, body, queued = false) {
    if (BLOCKED.has(body.status) || BLOCKED.has(body.kind)) return { status: 422, payload: { contract: CONTRACT, outcome: "rejected", code: "blocked" } };
    if (task.role !== session.role) return { status: 404, payload: { contract: CONTRACT, outcome: "rejected", code: "not-found" } };
    const parcelStillOpen = body.status === "scanned" && task.parcels.some((item) => item.id === body.parcelId && item.status !== "scanned");
    if (body.expectedVersion !== task.version && !(queued && parcelStillOpen)) return { status: 409, payload: { contract: CONTRACT, outcome: "rejected", code: "stale", version: task.version } };
    if (body.status !== "scanned" && body.status !== "arrived") return { status: 422, payload: { contract: CONTRACT, outcome: "rejected", code: "invalid" } };
    if (body.status === "scanned") {
      const item = task.parcels.find((parcelRow) => parcelRow.id === body.parcelId);
      if (!item) return { status: 422, payload: { contract: CONTRACT, outcome: "rejected", code: "invalid" } };
      if (item.status === "scanned") return { status: 409, payload: { contract: CONTRACT, outcome: "rejected", code: "duplicate", version: task.version } };
      item.status = "scanned";
    }
    if (body.status === "arrived") task.status = "arrived";
    task.version += 1;
    return { status: 200, payload: { contract: CONTRACT, outcome: "confirmed", code: "confirmed", task: project(task, session.role), version: task.version, parcelId: body.parcelId || null } };
  }

  function handle(method, url, headers, raw) {
    if (headers["x-dev-simulate"] === "timeout") return { status: 503, payload: { contract: CONTRACT, outcome: "unavailable", code: "timeout" } };
    if (headers["x-dev-simulate"] === "reject") return { status: 422, payload: { contract: CONTRACT, outcome: "rejected", code: "rejected" } };
    if (headers["x-dev-simulate"] === "stale") return { status: 409, payload: { contract: CONTRACT, outcome: "rejected", code: "stale" } };
    const path = url.pathname;
    if (method === "POST" && path === "/dev/driver/session") {
      const body = JSON.parse(raw || "{}");
      const phone = String(body.phone || "").replace(/\s/g, "");
      if (body.code !== CODE || (phone !== PICKUP_PHONE && phone !== DELIVERY_PHONE)) {
        return { status: 401, payload: { contract: CONTRACT, outcome: "rejected", code: "unauthorized" } };
      }
      const role = phone === PICKUP_PHONE ? "pickup" : "delivery";
      const token = `dev.${randomBytes(16).toString("hex")}`;
      const actor = role === "pickup" ? "DM-DRV-021" : "DM-DRV-022";
      state.sessions.set(token, { token, actor, role, phone });
      return { status: 200, payload: { contract: CONTRACT, outcome: "confirmed", token, actor, role, capabilities: capabilities(role) } };
    }
    const session = authenticate(headers.authorization);
    if (!session) return { status: 401, payload: { contract: CONTRACT, outcome: "rejected", code: "unauthorized" } };
    if (method === "GET" && path === "/dev/driver/session") {
      return { status: 200, payload: { contract: CONTRACT, actor: session.actor, role: session.role, capabilities: capabilities(session.role) } };
    }
    if (method === "GET" && path === "/dev/driver/shift") {
      return { status: 200, payload: { contract: CONTRACT, ...state.shift[session.role] } };
    }
    if (method === "GET" && path === "/dev/driver/tasks") {
      const tasks = state.tasks.filter((task) => task.role === session.role).map((task) => project(task, session.role));
      return { status: 200, payload: { contract: CONTRACT, tasks } };
    }
    if (method === "GET" && path === "/dev/driver/offers") {
      const offers = state.offers.filter((offer) => offer.role === session.role).map((offer) => ({ ...offer }));
      return { status: 200, payload: { contract: CONTRACT, offers } };
    }
    const taskMatch = path.match(/^\/dev\/driver\/tasks\/([A-Za-z0-9-]+)$/);
    if (method === "GET" && taskMatch) {
      const task = state.tasks.find((item) => item.id === taskMatch[1] && item.role === session.role);
      if (!task) return { status: 404, payload: { contract: CONTRACT, outcome: "rejected", code: "not-found" } };
      return { status: 200, payload: { contract: CONTRACT, task: project(task, session.role) } };
    }
    if (method !== "POST") return { status: 404, payload: { contract: CONTRACT, outcome: "rejected", code: "not-found" } };
    const key = headers["idempotency-key"];
    if (!key || key.length > 80) return { status: 400, payload: { contract: CONTRACT, outcome: "rejected", code: "idempotency-required" } };
    const digest = hash(raw || "");
    const prior = state.replay.get(`${session.actor}:${key}`);
    if (prior) {
      if (prior.digest !== digest) return { status: 409, payload: { contract: CONTRACT, outcome: "rejected", code: "conflict" } };
      return { status: prior.status, payload: { ...prior.payload, outcome: prior.payload.outcome === "confirmed" ? "replayed" : prior.payload.outcome } };
    }
    let result;
    if (path === "/dev/driver/shift") {
      const body = JSON.parse(raw || "{}");
      const shift = state.shift[session.role];
      if (body.expectedVersion !== shift.version) result = { status: 409, payload: { contract: CONTRACT, outcome: "rejected", code: "stale", version: shift.version } };
      else if (body.action !== "start" && body.action !== "end") result = { status: 422, payload: { contract: CONTRACT, outcome: "rejected", code: "invalid" } };
      else {
        shift.status = body.action === "start" ? "active" : "off";
        shift.version += 1;
        result = { status: 200, payload: { contract: CONTRACT, outcome: "confirmed", shift: shift.status, version: shift.version } };
      }
    } else if (taskMatch && path.endsWith("/status") === false) {
      result = { status: 404, payload: { contract: CONTRACT, outcome: "rejected", code: "not-found" } };
    } else {
      const statusMatch = path.match(/^\/dev\/driver\/tasks\/([A-Za-z0-9-]+)\/status$/);
      const offerMatch = path.match(/^\/dev\/driver\/offers\/([A-Za-z0-9-]+)$/);
      if (statusMatch) {
        const task = state.tasks.find((item) => item.id === statusMatch[1]);
        const body = JSON.parse(raw || "{}");
        result = task ? applyStatus(session, task, body) : { status: 404, payload: { contract: CONTRACT, outcome: "rejected", code: "not-found" } };
      } else if (offerMatch) {
        const offer = state.offers.find((item) => item.id === offerMatch[1] && item.role === session.role);
        const body = JSON.parse(raw || "{}");
        if (!offer) result = { status: 404, payload: { contract: CONTRACT, outcome: "rejected", code: "not-found" } };
        else if (body.expectedVersion !== offer.version) result = { status: 409, payload: { contract: CONTRACT, outcome: "rejected", code: "stale", version: offer.version } };
        else if (body.action === "accept") {
          offer.status = "pending";
          offer.version += 1;
          result = { status: 202, payload: { contract: CONTRACT, outcome: "pending", status: offer.status, version: offer.version } };
        } else if (body.action === "decline") {
          offer.status = "declined";
          offer.version += 1;
          result = { status: 200, payload: { contract: CONTRACT, outcome: "confirmed", status: offer.status, version: offer.version } };
        } else result = { status: 422, payload: { contract: CONTRACT, outcome: "rejected", code: "invalid" } };
      } else if (path === "/dev/driver/sync") {
        const body = JSON.parse(raw || "{}");
        const operations = Array.isArray(body.operations) ? body.operations : [];
        const results = operations.map((operation) => {
          if (BLOCKED.has(operation.kind) || BLOCKED.has(operation.status)) {
            return { id: operation.id, outcome: "rejected", code: "blocked" };
          }
          const task = state.tasks.find((item) => item.id === (operation.taskId || "DM-TASK-2048"));
          const applied = task ? applyStatus(session, task, { ...operation, expectedVersion: operation.expectedVersion }, true) : { status: 404, payload: { outcome: "rejected", code: "not-found" } };
          return { id: operation.id, outcome: applied.payload.outcome, code: applied.payload.code, version: applied.payload.version || null, parcelId: operation.parcelId || null };
        });
        const confirmed = results.some((item) => item.outcome === "confirmed");
        result = { status: confirmed ? 200 : 422, payload: { contract: CONTRACT, outcome: confirmed ? "confirmed" : "rejected", results } };
      } else result = { status: 404, payload: { contract: CONTRACT, outcome: "rejected", code: "not-found" } };
    }
    remember(`${session.actor}:${key}`, digest, result.status, result.payload);
    return result;
  }

  return function app(request, response) {
    const headers = Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name.toLowerCase(), value]));
    response.setHeader("content-type", "application/json; charset=utf-8");
    response.setHeader("access-control-allow-origin", "https://localhost");
    response.setHeader("access-control-allow-headers", "authorization, content-type, idempotency-key, x-dev-simulate");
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
        result = { status: 400, payload: { contract: CONTRACT, outcome: "rejected", code: "invalid" } };
      }
      response.writeHead(result.status);
      response.end(JSON.stringify(result.payload));
      const path = new URL(request.url, "http://127.0.0.1").pathname;
      process.stdout.write(`${request.method} ${path} ${result.status}\n`);
    });
  };
}

export function listenDevApi(port = 8787) {
  const server = createServer(createDevApi());
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  listenDevApi(8787).then(() => {
    process.stdout.write("dev-api listening on 127.0.0.1:8787\n");
  });
}
