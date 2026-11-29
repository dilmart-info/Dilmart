import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import test from "node:test";
import { listenDevApi } from "../dev-server/server.mjs";
import { devCall } from "../www/src/dev-api.js";

function call(port, method, path, { token, body, key, simulate } = {}) {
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

test("development API validates session, role isolation, transitions, and idempotency", async () => {
  const server = await listenDevApi(0);
  const port = server.address().port;
  assert.equal(server.address().address, "127.0.0.1");
  try {
    const missing = await call(port, "GET", "/dev/driver/tasks");
    assert.equal(missing.status, 401);
    const pickup = await login(port, "07701234567");
    const delivery = await login(port, "07801234567");
    const tasks = await call(port, "GET", "/dev/driver/tasks", { token: pickup });
    assert.equal(tasks.status, 200);
    assert.equal(tasks.json.tasks.length, 1);
    assert.equal(tasks.json.tasks[0].id, "DM-TASK-2048");
    assert.equal(tasks.raw.includes("07700000000"), false);
    assert.equal(tasks.raw.includes("codAmount"), false);
    assert.equal(tasks.raw.includes("سارة"), false);
    const hidden = await call(port, "GET", "/dev/driver/tasks/DM-TASK-3101", { token: pickup });
    assert.equal(hidden.status, 404);
    const visible = await call(port, "GET", "/dev/driver/tasks/DM-TASK-3101", { token: delivery });
    assert.equal(visible.status, 200);
    assert.equal(visible.json.task.customer.name, "سارة كريم");
    assert.equal(visible.json.task.codAmount, 15000);
    const shift = await call(port, "POST", "/dev/driver/shift", {
      token: pickup,
      key: "shift-1",
      body: { action: "start", expectedVersion: 0 },
    });
    assert.equal(shift.status, 200);
    assert.equal(shift.json.outcome, "confirmed");
    const replay = await call(port, "POST", "/dev/driver/shift", {
      token: pickup,
      key: "shift-1",
      body: { action: "start", expectedVersion: 0 },
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.json.outcome, "replayed");
    assert.equal(replay.json.version, 1);
    const conflict = await call(port, "POST", "/dev/driver/shift", {
      token: pickup,
      key: "shift-1",
      body: { action: "end", expectedVersion: 0 },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.json.code, "conflict");
    const scanned = await call(port, "POST", "/dev/driver/tasks/DM-TASK-2048/status", {
      token: pickup,
      key: "scan-1",
      body: { parcelId: "DM-P-2048", status: "scanned", expectedVersion: 1 },
    });
    assert.equal(scanned.status, 200);
    assert.equal(scanned.json.outcome, "confirmed");
    assert.equal(scanned.json.task.parcels.find((item) => item.id === "DM-P-2048").status, "scanned");
    const duplicate = await call(port, "POST", "/dev/driver/tasks/DM-TASK-2048/status", {
      token: pickup,
      key: "scan-2",
      body: { parcelId: "DM-P-2048", status: "scanned", expectedVersion: scanned.json.version },
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.json.code, "duplicate");
    const invalid = await call(port, "POST", "/dev/driver/tasks/DM-TASK-2048/status", {
      token: pickup,
      key: "scan-3",
      body: { parcelId: "NOT-A-PARCEL", status: "scanned", expectedVersion: scanned.json.version },
    });
    assert.equal(invalid.status, 422);
    assert.equal(invalid.json.code, "invalid");
    const stale = await call(port, "POST", "/dev/driver/tasks/DM-TASK-2048/status", {
      token: pickup,
      key: "scan-4",
      body: { parcelId: "DM-P-2049", status: "scanned", expectedVersion: 1 },
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.json.code, "stale");
    const blocked = await call(port, "POST", "/dev/driver/sync", {
      token: pickup,
      key: "sync-blocked",
      body: { operations: [{ id: "money-1", kind: "remit", status: "remit", expectedVersion: scanned.json.version }] },
    });
    assert.equal(blocked.status, 422);
    assert.equal(blocked.json.results[0].code, "blocked");
    assert.equal(blocked.json.results[0].outcome, "rejected");
    const queued = await call(port, "POST", "/dev/driver/sync", {
      token: pickup,
      key: "sync-scan",
      body: { operations: [{ id: "scan-DM-P-2049", kind: "scan", parcelId: "DM-P-2049", status: "scanned", taskId: "DM-TASK-2048", expectedVersion: 1 }] },
    });
    assert.equal(queued.status, 200);
    assert.equal(queued.json.results[0].outcome, "confirmed");
    const offer = await call(port, "POST", "/dev/driver/offers/DM-OFFER-2048", {
      token: pickup,
      key: "offer-1",
      body: { action: "accept", expectedVersion: 1 },
    });
    assert.equal(offer.status, 202);
    assert.equal(offer.json.outcome, "pending");
    const simulated = await call(port, "GET", "/dev/driver/tasks", { token: pickup, simulate: "reject" });
    assert.equal(simulated.status, 422);
    const missingKey = await call(port, "POST", "/dev/driver/sync", {
      token: pickup,
      body: { operations: [] },
    });
    assert.equal(missingKey.status, 400);
    assert.equal(missingKey.json.code, "idempotency-required");
  } finally {
    await new Promise((resolve) => server.close(resolve));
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
