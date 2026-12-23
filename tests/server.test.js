const test = require("node:test");
const assert = require("node:assert");
const http = require("http");
const { createServer } = require("../app/server");
const { computeTarget } = require("../app/geometry");

function post(port, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request(
      { host: "127.0.0.1", port, path: "/instagram", method: "POST",
        headers: { "Content-Type": "application/json", ...headers } },
      (res) => {
        let out = "";
        res.on("data", (c) => (out += c));
        res.on("end", () => resolve({ status: res.statusCode, json: JSON.parse(out) }));
      }
    );
    req.on("error", reject);
    req.end(data);
  });
}
const payload = (tabId) => ({ tabId, index: 0, tabCount: 1, window: { left: 0, top: 0, width: 1200, height: 800, state: "normal" } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("response is held until the creature reaches the tab", async () => {
  let releaseNow;
  const srv = createServer({ port: 0, run: async (p, release) => { await sleep(150); releaseNow = Date.now(); release(); await sleep(100); } });
  const port = await srv.listen();
  const t0 = Date.now();
  const r = await post(port, payload(1));
  assert.ok(Date.now() - t0 >= 140, "must wait for animation");
  assert.deepStrictEqual(r.json, { close: true });
  await srv.close();
});

test("duplicate trigger for same tab is ignored", async () => {
  let runs = 0;
  const srv = createServer({ port: 0, run: async (p, release) => { runs++; await sleep(200); release(); } });
  const port = await srv.listen();
  const [a, b] = await Promise.all([post(port, payload(7)), sleep(30).then(() => post(port, payload(7)))]);
  assert.strictEqual(a.json.close, true);
  assert.strictEqual(b.json.close, false);
  assert.strictEqual(runs, 1);
  await srv.close();
});

test("two different tabs run one after the other, never overlapping", async () => {
  let running = 0, maxRunning = 0, order = [];
  const srv = createServer({ port: 0, run: async (p, release) => {
    running++; maxRunning = Math.max(maxRunning, running); order.push(p.tabId);
    await sleep(100); release(); await sleep(50); running--;
  } });
  const port = await srv.listen();
  const rs = await Promise.all([post(port, payload(1)), post(port, payload(2)), post(port, payload(3))]);
  assert.ok(rs.every((r) => r.json.close === true));
  assert.strictEqual(maxRunning, 1);
  assert.deepStrictEqual(order, [1, 2, 3]);
  await srv.close();
});

test("same tab can trigger again after its animation finished", async () => {
  let runs = 0;
  const srv = createServer({ port: 0, run: async (p, release) => { runs++; release(); } });
  const port = await srv.listen();
  await post(port, payload(5));
  await sleep(20);
  await post(port, payload(5));
  assert.strictEqual(runs, 2);
  await srv.close();
});

test("a crashing animation still releases the tab (tab gets closed)", async () => {
  const srv = createServer({ port: 0, run: async () => { throw new Error("boom"); } });
  const port = await srv.listen();
  const r = await post(port, payload(9));
  assert.strictEqual(r.json.close, true);
  await srv.close();
});

test("web pages (non-extension origins) are rejected", async () => {
  const srv = createServer({ port: 0, run: async (p, rel) => rel() });
  const port = await srv.listen();
  const r = await post(port, payload(1), { Origin: "https://evil.example" });
  assert.strictEqual(r.status, 403);
  await srv.close();
});

test("geometry: later tabs are further right, stays on screen top", () => {
  const w = { left: -8, top: -8, width: 1936, height: 1048 };
  const a = computeTarget(w, 0, 5), b = computeTarget(w, 4, 5);
  assert.ok(b.x > a.x);
  assert.ok(a.feetY >= 68);
});
