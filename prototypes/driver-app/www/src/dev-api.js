/** Development-only client. The only permitted origin is the loopback task API. */
const ORIGIN = "http://127.0.0.1:8787";

export async function devCall(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 4000);
  try {
    const headers = { accept: "application/json" };
    if (options.body) headers["content-type"] = "application/json";
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    if (options.idempotencyKey) headers["idempotency-key"] = options.idempotencyKey;
    if (options.simulate) headers["x-dev-simulate"] = options.simulate;
    const response = await globalThis.fetch(`${options.origin || ORIGIN}${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    return { status: response.status, payload };
  } catch (error) {
    const timedOut = error && error.name === "AbortError";
    return { status: 0, payload: { outcome: "unavailable", code: timedOut ? "timeout" : "unavailable" } };
  } finally {
    clearTimeout(timer);
  }
}

export const devSession = (phone, code) => devCall("/dev/driver/session", { method: "POST", body: { phone, code } });
export const devTasks = (token) => devCall("/dev/driver/tasks", { token });
export const devShift = (token, body, key) => devCall("/dev/driver/shift", { method: "POST", token, body, idempotencyKey: key });
export const devSync = (token, operations, key) => devCall("/dev/driver/sync", { method: "POST", token, body: { operations }, idempotencyKey: key });
export const devOffer = (token, id, body, key) => devCall(`/dev/driver/offers/${id}`, { method: "POST", token, body, idempotencyKey: key });
