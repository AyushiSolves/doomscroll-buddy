// Local HTTP server the extension talks to. Pure Node (no Electron) so it is
// easy to test.
//
// POST /instagram  -> queued; the response is held open until `run` calls
//                     release(), then the extension gets {"close": true}.
// GET  /ping       -> {"ok": true}

const http = require("http");

function createServer({ port = 47821, run }) {
  const queue = [];
  const active = new Set(); // tab ids queued or running (duplicate guard)
  let busy = false;

  function reply(res, status, body) {
    if (res.writableEnded || res.destroyed) return;
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  }

  async function pump() {
    if (busy) return;
    const item = queue.shift();
    if (!item) return;
    busy = true;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      reply(item.res, 200, { close: true });
    };
    try {
      await run(item.payload, release);
    } catch (err) {
      console.error("animation failed:", err);
    } finally {
      release(); // never leave the extension hanging
      active.delete(item.payload.tabId);
      busy = false;
      pump();
    }
  }

  const server = http.createServer((req, res) => {
    // Only the Chrome extension may call us (blocks random web pages).
    const origin = req.headers.origin;
    if (origin && !origin.startsWith("chrome-extension://")) {
      return reply(res, 403, { error: "forbidden" });
    }
    if (req.method === "GET" && req.url === "/ping") {
      return reply(res, 200, { ok: true });
    }
    if (req.method !== "POST" || req.url !== "/instagram") {
      return reply(res, 404, { error: "not found" });
    }

    let body = "";
    req.on("data", (c) => {
      body += c;
      if (body.length > 10000) req.destroy();
    });
    req.on("end", () => {
      let payload;
      try {
        payload = JSON.parse(body);
      } catch {
        return reply(res, 400, { error: "bad json" });
      }
      if (typeof payload.tabId !== "number" || !payload.window) {
        return reply(res, 400, { error: "bad payload" });
      }
      if (active.has(payload.tabId)) {
        return reply(res, 200, { close: false, duplicate: true });
      }
      active.add(payload.tabId);
      const item = { payload, res };
      queue.push(item);
      // If the extension disconnects while we're still waiting in line, drop it.
      res.on("close", () => {
        const i = queue.indexOf(item);
        if (i !== -1) {
          queue.splice(i, 1);
          active.delete(payload.tabId);
        }
      });
      pump();
    });
  });

  return {
    listen: () =>
      new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => resolve(server.address().port));
      }),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

module.exports = { createServer };
