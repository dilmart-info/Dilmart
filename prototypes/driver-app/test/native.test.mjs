import assert from "node:assert/strict";
import test from "node:test";
import { recordBarcode, scanBarcode } from "../www/src/native.js";

function fakeElement() {
  return { type: "", className: "", textContent: "", remove() {}, addEventListener() {} };
}

function installFakes(decoded) {
  const listeners = [];
  const scanner = {
    requestPermissions: async () => ({ camera: "granted" }),
    addListener: async (event, callback) => {
      const entry = { event, callback };
      listeners.push(entry);
      return { remove: async () => { listeners.splice(listeners.indexOf(entry), 1); } };
    },
    startScan: async () => {
      queueMicrotask(() => listeners.filter((item) => item.event === "barcodeScanned")
        .forEach((item) => item.callback({ barcode: { rawValue: decoded } })));
    },
    stopScan: async () => {},
  };
  const classList = { add() {}, remove() {} };
  globalThis.document = {
    createElement: fakeElement,
    documentElement: { classList },
    body: { classList, appendChild() {} },
  };
  globalThis.Capacitor = { registerPlugin: (name) => (name === "BarcodeScanner" ? scanner : null) };
  return listeners;
}

test("a recorded scan is scoped to its task so a new task can scan the same parcel", async () => {
  const calls = [];
  globalThis.Capacitor = { registerPlugin: (name) => (name === "DriverDev" ? { recordScan: async (args) => { calls.push(args); return { result: "recorded" }; } } : null) };
  try {
    await recordBarcode("DM-P-2048", "DM-TASK-2048");
    assert.deepEqual(calls, [{ barcode: "DM-P-2048", taskId: "DM-TASK-2048" }]);
  } finally {
    delete globalThis.Capacitor;
  }
});

test("each camera scan removes its barcode listener when it settles", async () => {
  const listeners = installFakes("DM-P-2050");
  try {
    for (let round = 0; round < 3; round += 1) {
      const result = await scanBarcode();
      assert.deepEqual(result, { code: "DM-P-2050", reason: "ok" });
      await new Promise((resolve) => setTimeout(resolve, 0));
      assert.equal(listeners.length, 0, `listeners left after scan ${round + 1}`);
    }
  } finally {
    delete globalThis.Capacitor;
    delete globalThis.document;
  }
});
