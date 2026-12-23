// Doomscroll Buddy - desktop app (Electron main process).
// Invisible until Instagram is opened. Lives in the system tray.

const path = require("path");
const { app, BrowserWindow, Tray, Menu, screen, ipcMain } = require("electron");
const { createServer } = require("./server");
const { computeTarget } = require("./geometry");

const STRIP_H = 140; // overlay height: just a strip around the tab bar
const FEET_LOCAL_Y = 110; // where the creature's feet are inside the strip
const MARGIN = 60; // start/end this far outside the screen edge
const WATCHDOG_MS = 20000;

let overlay = null;
let overlayReady = null;
let tray = null;

if (!app.requestSingleInstanceLock()) app.quit();

// Rendering fixes for transparent, always-on-top overlays on Windows:
// - software rendering avoids invisible/black transparent windows on some GPUs
// - disabling occlusion tracking stops Windows from deciding the overlay is
//   "hidden behind other windows" and pausing its animation
app.disableHardwareAcceleration();
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");

function createOverlay() {
  overlay = new BrowserWindow({
    width: 800,
    height: STRIP_H,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false, // keep animating even if Windows thinks it's hidden
    },
  });
  // Show what the overlay page says/does in this terminal (helps debugging).
  overlay.webContents.on("console-message", (...args) => {
    const msg = args[0] && args[0].message !== undefined ? args[0].message : args[2];
    console.log("[overlay]", msg);
  });
  overlay.webContents.on("did-fail-load", (_e, code, desc) => console.error("[overlay] failed to load:", code, desc));
  overlay.webContents.on("render-process-gone", (_e, d) => console.error("[overlay] renderer crashed:", d.reason));
  overlay.setAlwaysOnTop(true, "screen-saver");
  overlay.setIgnoreMouseEvents(true); // clicks pass straight through
  overlayReady = new Promise((r) => overlay.webContents.once("did-finish-load", r));
  overlay.loadFile(path.join(__dirname, "overlay.html"));
}

// Build the animation job (in overlay-local coordinates) from the extension's data.
function buildJob(payload) {
  const w = payload.window || {};
  const minimized = w.state === "minimized";
  let target;
  if (minimized || w.width == null) {
    const d = screen.getPrimaryDisplay();
    target = { x: d.bounds.x + d.bounds.width / 2, feetY: d.bounds.y + 70 };
  } else {
    target = computeTarget(w, payload.index || 0, payload.tabCount || 1);
  }
  const display = screen.getDisplayNearestPoint({ x: target.x, y: target.feetY });
  const b = display.bounds;

  // Walk in from whichever screen edge is closer to the tab, leave the same way.
  const fromLeft = target.x - b.x < b.x + b.width - target.x;
  const edgeX = fromLeft ? -MARGIN : b.width + MARGIN;

  // Keep the strip fully on the screen (no negative coordinates).
  const winY = Math.max(b.y, target.feetY - FEET_LOCAL_Y);
  const bounds = { x: b.x, y: winY, width: b.width, height: STRIP_H };
  return {
    bounds,
    job: {
      startX: edgeX,
      targetX: Math.min(Math.max(target.x - b.x, 40), b.width - 40),
      exitX: edgeX,
      feetY: Math.min(target.feetY - winY, STRIP_H - 6),
    },
  };
}

// Run one full animation. Calls release() when the creature hits the tab.
async function runAnimation(payload, release) {
  console.log("Instagram tab received from Chrome -> starting creature");
  await overlayReady;
  const { bounds, job } = buildJob(payload);
  overlay.setBounds(bounds);

  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(dog);
      ipcMain.removeListener("buddy:reached", onReached);
      ipcMain.removeListener("buddy:finished", finish);
      overlay.hide(); // creature disappears completely
      resolve();
    };
    const onReached = () => {
      console.log("Creature reached the tab -> closing it");
      release();
    };
    const dog = setTimeout(() => {
      console.error("WATCHDOG: the animation never finished, so the overlay is probably not rendering.");
      release(); // never leave the tab open because of a stuck animation
      finish();
    }, WATCHDOG_MS);

    ipcMain.on("buddy:reached", onReached);
    ipcMain.on("buddy:finished", finish);

    overlay.setAlwaysOnTop(true, "screen-saver");
    overlay.showInactive(); // show without stealing keyboard focus
    console.log("Overlay shown at", JSON.stringify(bounds), "job", JSON.stringify(job));
    overlay.webContents.send("buddy:run", job);
  });
}

function createTray() {
  tray = new Tray(path.join(__dirname, "assets", "tray.png"));
  tray.setToolTip("Doomscroll Buddy");
  const startsWithWindows = () => app.getLoginItemSettings({ args: [app.getAppPath()] }).openAtLogin;
  const build = () =>
    Menu.buildFromTemplate([
      { label: "Doomscroll Buddy is watching", enabled: false },
      {
        label: "Start with Windows",
        type: "checkbox",
        checked: startsWithWindows(),
        click: (item) => {
          app.setLoginItemSettings({ openAtLogin: item.checked, args: [app.getAppPath()] });
        },
      },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ]);
  tray.setContextMenu(build());
  tray.on("right-click", () => tray.setContextMenu(build()));
}

app.whenReady().then(async () => {
  createOverlay();
  createTray();
  const server = createServer({ run: runAnimation });
  try {
    await server.listen();
    console.log("Doomscroll Buddy is running (look for the orange tray icon). Keep this window open.");
  } catch (err) {
    console.error("Could not start local server on port 47821:", err.message);
    app.quit();
  }
});

// Keep running with no windows visible.
app.on("window-all-closed", (e) => e.preventDefault());
