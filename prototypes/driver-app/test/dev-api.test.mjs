import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { listenDevApi } from "../dev-server/server.mjs";
import { devCall } from "../www/src/dev-api.js";

function call(port, method, path, { token, body, key, simulate, dispatch } = {}) {
  const payload = body === undefined ? null : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = request({
      host: "127.0.0.1",
      port,
      method,
      path,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(key ? { "idempotency-key": key } : {}),
        ...(simulate ? { "x-dev-simulate": simulate } : {}),
        ...(dispatch ? { "x-dev-dispatch": "1" } : {}),
      },
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve({ status: response.statusCode, json: raw ? JSON.parse(raw) : {}, raw });
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function login(port, phone) {
  const response = await call(port, "POST", "/dev/driver/session", { body: { phone, code: "482196" } });
  assert.equal(response.status, 200);
  return response.json.token;
}

async function assign(port, token, offerId) {
  const shift = await call(port, "POST", "/dev/driver/shift", {
    token, key: "shift-start", body: { action: "start", expectedVersion: 0 },
  });
  assert.equal(shift.json.outcome, "confirmed");
  const before = await call(port, "GET", "/dev/driver/tasks", { token });
  assert.equal(before.json.tasks.length, 0);
  const offer = await call(port, "POST", `/dev/driver/offers/${offerId}`, {
    token, key: "offer-accept", body: { action: "accept", expectedVersion: 1 },
  });
  assert.equal(offer.status, 202);
  assert.equal(offer.json.outcome, "pending");
  assert.equal(offer.json.task, null);
  const pending = await call(port, "GET", "/dev/driver/tasks", { token });
  assert.equal(pending.json.tasks.length, 0);
  const missingHeader = await call(port, "POST", "/dev/driver/dispatch", {
    token, key: "dispatch-missing", body: { action: "assign", offerId, expectedVersion: offer.json.version },
  });
  assert.equal(missingHeader.status, 422);
  assert.equal(missingHeader.json.code, "dispatch-required");
  const assigned = await call(port, "POST", "/dev/driver/dispatch", {
    token, key: "dispatch-assign", dispatch: true, body: { action: "assign", offerId, expectedVersion: offer.json.version },
  });
  assert.equal(assigned.json.outcome, "confirmed");
  return { version: assigned.json.task.version, shiftVersion: shift.json.version, task: assigned.json.task };
}

function transition(port, token, taskId, body, key) {
  return call(port, "POST", `/dev/driver/tasks/${taskId}/transition`, { token, body, key });
}

test("pickup lifecycle assigns only after dispatch and isolates customer data", async () => {
  const server = await listenDevApi(0);
  const port = server.address().port;
  assert.equal(server.address().address, "127.0.0.1");
  try {
    assert.equal((await call(port, "GET", "/dev/driver/tasks")).status, 401);
    const pickup = await login(port, "07701234567");
    const delivery = await login(port, "07801234567");
    const hidden = await call(port, "GET", "/dev/driver/tasks/DM-TASK-3101", { token: pickup });
    assert.equal(hidden.status, 404);
    const unassigned = await call(port, "GET", "/dev/driver/tasks/DM-TASK-3101", { token: delivery });
    assert.equal(unassigned.status, 404);
    const { version } = await assign(port, pickup, "DM-OFFER-2048");
    const tasks = await call(port, "GET", "/dev/driver/tasks", { token: pickup });
    assert.equal(tasks.json.tasks.length, 1);
    assert.equal(tasks.json.tasks[0].id, "DM-TASK-2048");
    assert.equal(tasks.raw.includes("07700000000"), false);
    assert.equal(tasks.raw.includes("codAmount"), false);
    assert.equal(tasks.raw.includes("سارة"), false);
    assert.equal(tasks.raw.includes("أحمد"), false);
    const other = await call(port, "GET", "/dev/driver/tasks/DM-TASK-2048", { token: delivery });
    assert.equal(other.status, 404);
    const blockedEnd = await call(port, "POST", "/dev/driver/shift", {
      token: pickup, key: "shift-end-open", body: { action: "end", expectedVersion: 1 },
    });
    assert.equal(blockedEnd.status, 422);
    assert.equal(blockedEnd.json.code, "obligations");
    const arrived = await transition(port, pickup, "DM-TASK-2048", { transition: "arrive-merchant", expectedVersion: version }, "arrive");
    assert.equal(arrived.json.outcome, "confirmed");
    const scanned = await transition(port, pickup, "DM-TASK-2048", { transition: "scan", parcelId: "DM-P-2048", expectedVersion: arrived.json.version }, "scan-2048");
    assert.equal(scanned.json.task.parcels.find((item) => item.id === "DM-P-2048").status, "scanned");
    const duplicate = await transition(port, pickup, "DM-TASK-2048", { transition: "scan", parcelId: "DM-P-2048", expectedVersion: scanned.json.version }, "scan-2048-again");
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.json.code, "duplicate");
    const invalid = await transition(port, pickup, "DM-TASK-2048", { transition: "scan", parcelId: "NOT-A-PARCEL", expectedVersion: scanned.json.version }, "scan-bad");
    assert.equal(invalid.json.code, "invalid");
    const stale = await transition(port, pickup, "DM-TASK-2048", { transition: "scan", parcelId: "DM-P-2049", expectedVersion: 1 }, "scan-stale");
    assert.equal(stale.json.code, "stale");
    const early = await transition(port, pickup, "DM-TASK-2048", { transition: "pickup-complete", expectedVersion: scanned.json.version }, "pickup-early");
    assert.equal(early.json.code, "obligations");
    const missingTask = await call(port, "POST", "/dev/driver/sync", {
      token: pickup, key: "sync-no-task", body: { operations: [{ id: "scan-x", kind: "scan", parcelId: "DM-P-2049", status: "scanned" }] },
    });
    assert.equal(missingTask.json.results[0].code, "task-required");
    const queued = await call(port, "POST", "/dev/driver/sync", {
      token: pickup,
      key: "sync-scan",
      body: { operations: [{ id: "scan-DM-P-2049", kind: "scan", parcelId: "DM-P-2049", status: "scanned", taskId: "DM-TASK-2048", expectedVersion: 1 }] },
    });
    assert.equal(queued.json.results[0].outcome, "confirmed");
    const damaged = await transition(port, pickup, "DM-TASK-2048", { transition: "damaged", parcelId: "DM-P-2050", expectedVersion: queued.json.results[0].version }, "damage");
    assert.equal(damaged.json.task.parcels.find((item) => item.id === "DM-P-2050").status, "damaged");
    const replay = await transition(port, pickup, "DM-TASK-2048", { transition: "scan", parcelId: "DM-P-2048", expectedVersion: arrived.json.version }, "scan-2048");
    assert.equal(replay.json.outcome, "replayed");
    const finished = await transition(port, pickup, "DM-TASK-2048", { transition: "pickup-complete", expectedVersion: damaged.json.version }, "pickup-done");
    assert.equal(finished.json.outcome, "confirmed");
    const hub = await transition(port, pickup, "DM-TASK-2048", { transition: "hub-arrive", expectedVersion: finished.json.version }, "hub-arrive");
    assert.equal(hub.json.outcome, "confirmed");
    const inbound = await transition(port, pickup, "DM-TASK-2048", { transition: "hub-inbound", expectedVersion: hub.json.version }, "hub-in");
    assert.equal(inbound.json.task.phase, "hub-inbound");
    const confirmed = await call(port, "POST", "/dev/driver/dispatch", {
      token: pickup, key: "hub-confirm", dispatch: true, body: { action: "hub-confirm", taskId: "DM-TASK-2048", expectedVersion: inbound.json.version },
    });
    assert.equal(confirmed.json.outcome, "simulated");
    const outbound = await call(port, "POST", "/dev/driver/dispatch", {
      token: pickup, key: "outbound", dispatch: true, body: { action: "outbound", taskId: "DM-TASK-2048", expectedVersion: confirmed.json.version },
    });
    assert.equal(outbound.status, 422);
    const closed = await transition(port, pickup, "DM-TASK-2048", { transition: "close-task", expectedVersion: confirmed.json.version }, "close");
    assert.equal(closed.json.task.phase, "closed");
    const ended = await call(port, "POST", "/dev/driver/shift", {
      token: pickup, key: "shift-end", body: { action: "end", expectedVersion: 1 },
    });
    assert.equal(ended.json.outcome, "confirmed");
    assert.equal(ended.json.shift, "off");
    const isolated = await call(port, "POST", "/dev/driver/sim", {
      token: pickup, key: "sim-collect", body: { action: "collect", amount: 15000 },
    });
    assert.equal(isolated.status, 422);
    assert.equal(isolated.json.code, "isolated");
    const blocked = await call(port, "POST", "/dev/driver/sync", {
      token: pickup, key: "sync-blocked", body: { operations: [{ id: "money-1", kind: "remit", status: "remit", taskId: "DM-TASK-2048" }] },
    });
    assert.equal(blocked.json.results[0].code, "blocked");
    const conflict = await call(port, "POST", "/dev/driver/shift", {
      token: pickup, key: "shift-start", body: { action: "end", expectedVersion: 0 },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.json.code, "conflict");
    assert.equal((await call(port, "POST", "/dev/driver/sync", { token: pickup, body: { operations: [] } })).json.code, "idempotency-required");
    assert.equal((await call(port, "GET", "/dev/driver/tasks", { token: pickup, simulate: "reject" })).status, 422);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("delivery, hybrid, and finance stay inside the simulation", async () => {
  const server = await listenDevApi(0);
  const port = server.address().port;
  try {
    const delivery = await login(port, "07801234567");
    const first = await assign(port, delivery, "DM-OFFER-3101");
    assert.equal(first.task.customer.name, "سارة كريم");
    assert.equal(first.task.codAmount, 15000);
    let version = first.version;
    const arrived = await transition(port, delivery, "DM-TASK-3101", { transition: "customer-arrive", expectedVersion: version }, "arrive-customer");
    version = arrived.json.version;
    const badOtp = await transition(port, delivery, "DM-TASK-3101", { transition: "otp", code: "000000", expectedVersion: version }, "otp-bad");
    assert.equal(badOtp.json.code, "invalid");
    const otp = await transition(port, delivery, "DM-TASK-3101", { transition: "otp", code: "482196", expectedVersion: version }, "otp");
    const pod = await transition(port, delivery, "DM-TASK-3101", { transition: "pod", expectedVersion: otp.json.version }, "pod");
    assert.equal(pod.json.task.proof, "synthetic-pending");
    const real = await call(port, "POST", "/dev/driver/dispatch", {
      token: delivery, key: "real-delivered", dispatch: true, body: { action: "delivered", taskId: "DM-TASK-3101", expectedVersion: pod.json.version },
    });
    assert.equal(real.status, 422);
    assert.equal(real.json.code, "blocked");
    const simulated = await call(port, "POST", "/dev/driver/dispatch", {
      token: delivery, key: "sim-deliver", dispatch: true, body: { action: "sim-deliver", taskId: "DM-TASK-3101", expectedVersion: pod.json.version },
    });
    assert.equal(simulated.json.outcome, "simulated");
    assert.equal(simulated.json.task.phase, "sim-closed");
    assert.notEqual(simulated.json.task.status, "delivered");
    const short = await call(port, "POST", "/dev/driver/sim", {
      token: delivery, key: "collect-short", body: { action: "collect", amount: 12000 },
    });
    assert.equal(short.json.ledger.expected, 15000, "the expected amount comes from the task, not the client");
    assert.equal(short.json.ledger.collected, 12000);
    assert.equal(short.json.ledger.discrepancy, 3000);
    const collected = await call(port, "POST", "/dev/driver/sim", {
      token: delivery, key: "collect", body: { action: "collect", amount: 15000 },
    });
    assert.equal(collected.json.ledger.discrepancy, 0);
    assert.equal(collected.json.outcome, "simulated");
    assert.equal(collected.json.ledger.collected, 15000);
    assert.equal(collected.json.ledger.evidence, "pending");
    const unremitted = await call(port, "POST", "/dev/driver/shift", {
      token: delivery, key: "shift-unremitted", body: { action: "end", expectedVersion: 1 },
    });
    assert.equal(unremitted.json.code, "obligations", "collected custody blocks shift close until remitted");
    const remit = await call(port, "POST", "/dev/driver/sim", {
      token: delivery, key: "real-remit", body: { action: "remit", amount: 15000 },
    });
    assert.equal(remit.json.code, "blocked");
    const pending = await call(port, "POST", "/dev/driver/sim", {
      token: delivery, key: "sim-remit", body: { action: "sim-remit" },
    });
    assert.equal(pending.json.ledger.remittance, "pending");
    const held = await call(port, "POST", "/dev/driver/shift", {
      token: delivery, key: "shift-held", body: { action: "end", expectedVersion: 1 },
    });
    assert.equal(held.json.code, "obligations");
    const receipt = await call(port, "POST", "/dev/driver/sim", {
      token: delivery, key: "sim-receipt", body: { action: "sim-receipt" },
    });
    assert.match(receipt.json.ledger.receipt, /^SIM-RCP-/);
    const ended = await call(port, "POST", "/dev/driver/shift", {
      token: delivery, key: "shift-end", body: { action: "end", expectedVersion: 1 },
    });
    assert.equal(ended.json.shift, "off");

    const hybrid = await login(port, "07901234567");
    const hybridTask = await assign(port, hybrid, "DM-OFFER-4101");
    assert.equal(hybridTask.task.customer, undefined);
    assert.equal(JSON.stringify(hybridTask.task).includes("07800000000"), false);
    assert.equal(JSON.stringify(hybridTask.task).includes("codAmount"), false);
    let hybridVersion = hybridTask.version;
    for (const [name, body] of [
      ["arrive", { transition: "arrive-merchant" }],
      ["scan", { transition: "scan", parcelId: "DM-P-4101" }],
      ["complete", { transition: "pickup-complete" }],
      ["hub", { transition: "hub-arrive" }],
      ["inbound", { transition: "hub-inbound" }],
    ]) {
      const step = await transition(port, hybrid, "DM-TASK-4101", { ...body, expectedVersion: hybridVersion }, name);
      assert.equal(step.json.outcome, "confirmed", name);
      hybridVersion = step.json.version;
    }
    const hub = await call(port, "POST", "/dev/driver/dispatch", {
      token: hybrid, key: "hybrid-hub", dispatch: true, body: { action: "hub-confirm", taskId: "DM-TASK-4101", expectedVersion: hybridVersion },
    });
    const out = await call(port, "POST", "/dev/driver/dispatch", {
      token: hybrid, key: "hybrid-out", dispatch: true, body: { action: "outbound", taskId: "DM-TASK-4101", expectedVersion: hub.json.version },
    });
    assert.equal(out.json.task.stage, "delivery");
    assert.equal(out.json.task.customer.name, "أحمد ناصر");
    assert.equal(out.json.task.codAmount, 22000);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("failed delivery closes through the return simulation", async () => {
  const server = await listenDevApi(0);
  const port = server.address().port;
  try {
    const token = await login(port, "07801234567");
    const { version } = await assign(port, token, "DM-OFFER-3101");
    const arrived = await transition(port, token, "DM-TASK-3101", { transition: "customer-arrive", expectedVersion: version }, "arrive");
    const failed = await transition(port, token, "DM-TASK-3101", { transition: "fail-delivery", expectedVersion: arrived.json.version }, "fail");
    const authorized = await transition(port, token, "DM-TASK-3101", { transition: "return-authorize", expectedVersion: failed.json.version }, "return");
    const handed = await transition(port, token, "DM-TASK-3101", { transition: "return-handover", expectedVersion: authorized.json.version }, "handover");
    assert.equal(handed.json.task.phase, "return-closed");
    const ended = await call(port, "POST", "/dev/driver/shift", {
      token, key: "shift-end", body: { action: "end", expectedVersion: 1 },
    });
    assert.equal(ended.json.outcome, "confirmed");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("durable file restores assignment, parcels, and replay after restart", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dilmart-driver-"));
  const file = join(dir, "state.json");
  const first = await listenDevApi(0, { file });
  const port = first.address().port;
  let token;
  let scanBody;
  try {
    token = await login(port, "07701234567");
    const { version } = await assign(port, token, "DM-OFFER-2048");
    const arrived = await transition(port, token, "DM-TASK-2048", { transition: "arrive-merchant", expectedVersion: version }, "arrive");
    scanBody = { transition: "scan", parcelId: "DM-P-2048", expectedVersion: arrived.json.version };
    const scanned = await transition(port, token, "DM-TASK-2048", scanBody, "scan-2048");
    assert.equal(scanned.json.outcome, "confirmed");
  } finally {
    await new Promise((resolve) => first.close(resolve));
  }
  const second = await listenDevApi(0, { file });
  try {
    const tasks = await call(second.address().port, "GET", "/dev/driver/tasks", { token });
    assert.equal(tasks.json.tasks[0].parcels.find((item) => item.id === "DM-P-2048").status, "scanned");
    const replay = await transition(second.address().port, token, "DM-TASK-2048", scanBody, "scan-2048");
    assert.equal(replay.json.outcome, "replayed");
    assert.equal(replay.json.task.parcels.find((item) => item.id === "DM-P-2048").status, "scanned");
  } finally {
    await new Promise((resolve) => second.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
});

test("client treats timeout and connection failure as unconfirmed", async () => {
  const hanging = createServer(() => {});
  await new Promise((resolve) => hanging.listen(0, "127.0.0.1", resolve));
  const port = hanging.address().port;
  try {
    const timedOut = await devCall("/dev/driver/tasks", { origin: `http://127.0.0.1:${port}`, timeoutMs: 150 });
    assert.equal(timedOut.status, 0);
    assert.equal(timedOut.payload.code, "timeout");
    assert.notEqual(timedOut.payload.outcome, "confirmed");
    const closed = await devCall("/dev/driver/tasks", { origin: "http://127.0.0.1:1", timeoutMs: 400 });
    assert.equal(closed.status, 0);
    assert.equal(closed.payload.outcome, "unavailable");
  } finally {
    await new Promise((resolve) => hanging.close(resolve));
  }
});
