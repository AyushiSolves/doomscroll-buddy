// Pretends to be the Chrome extension: tells the running app "an Instagram
// tab opened" so you can see the creature without Chrome.
// Usage (while the app is running, in a SECOND terminal):  npm run simulate
const http = require("http");

const body = JSON.stringify({
  tabId: Math.floor(Math.random() * 1e9),
  index: 1,
  tabCount: 3,
  window: { left: 0, top: 0, width: 1920, height: 1040, state: "maximized" },
});

console.log("Sending a fake 'Instagram opened' message to the app...");
const req = http.request(
  { host: "127.0.0.1", port: 47821, path: "/instagram", method: "POST",
    headers: { "Content-Type": "application/json" } },
  (res) => {
    let out = "";
    res.on("data", (c) => (out += c));
    res.on("end", () => {
      console.log("App answered:", out, "(this arrives when the creature pounces)");
      console.log("If you SAW the creature at the top of your screen, the app works.");
    });
  }
);
req.on("error", () => {
  console.log("Could not reach the app on port 47821. It is not running.");
  console.log("Start it with:  npm start   (and keep that terminal open)");
});
req.end(body);
