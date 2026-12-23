# Doomscroll Buddy

A tiny orange creature that is invisible until you open Instagram in Chrome.
Then it walks in along the top of your screen, pounces on the Instagram tab (which closes),
walks away and disappears. Every time.

## How it works

```
 Chrome (extension)                         Windows (Electron app)
 ┌────────────────────┐   POST /instagram   ┌───────────────────────────┐
 │ background.js      │ ──────────────────▶ │ server.js  (127.0.0.1:47821)
 │ sees Instagram tab │   (held open...)    │   queues one animation at a time
 │                    │                     │ main.js → transparent,    │
 │                    │                     │   click-through overlay   │
 │ closes the tab  ◀──┼── {"close": true} ──│ overlay.js animates the   │
 └────────────────────┘  (when it pounces)  │   creature, then hides    │
                                            └───────────────────────────┘
```

1. The extension sees an Instagram tab and sends the Chrome window position + tab number to the app.
2. The app shows a transparent strip over the tab bar and walks the creature to the tab's estimated position.
3. The request is held open until the creature lands its pounce. The app then answers `{"close": true}`
   and the extension closes the tab with `chrome.tabs.remove`.
4. The creature walks away, the overlay hides. Nothing is visible any more.

Uses a local HTTP connection instead of Native Messaging: it needs no registry edits or extra
executables, and is just as reliable here.

## Folder structure

```
doomscroll-buddy/
├── package.json            npm scripts + Electron dependency
├── extension/              <- load this folder in Chrome
│   ├── manifest.json       extension settings (permissions: "tabs", localhost only)
│   ├── background.js       detects Instagram tabs, asks the app, closes the tab
│   └── icons/              16/48/128 px icons
├── app/                    <- the desktop app
│   ├── main.js             starts everything: tray icon, overlay window, server
│   ├── server.js           local server + queue + duplicate protection
│   ├── geometry.js         estimates where the tab is on screen (tweak numbers here)
│   ├── preload.js          safe bridge between main process and overlay page
│   ├── overlay.html        the creature (SVG artwork)
│   ├── overlay.css         walking / pounce / happy animations
│   ├── overlay.js          the timeline: walk in → pounce → walk away
│   └── assets/tray.png     tray icon
├── tools/                  helper scripts
│   ├── ensure-electron.js  downloads Electron binary before npm start if missing
│   └── simulate.js         simulates an Instagram tab (npm run simulate)
└── tests/                  automated tests (npm test)
```

## Install and run (Windows)

You need [Node.js LTS](https://nodejs.org) installed. Then, in PowerShell or Command Prompt:

```
cd path\to\doomscroll-buddy
npm install
npm start
```

You will see a small orange icon in the system tray (click `^` near the clock if hidden).
No window opens - that's correct. Right-click the icon for **Start with Windows** and **Quit**.

**Important:** Keep the terminal window open while running via `npm start`: closing it stops the desktop app.

To keep Doomscroll Buddy running with no terminal window open:

1. Right-click the orange tray icon and enable **Start with Windows** so it launches silently on sign-in.
2. Or launch `electron.exe` directly without a console window (after running `npm start` once so Electron is downloaded), via `Win + R` or a Windows shortcut:
   ```
   "path\to\doomscroll-buddy\node_modules\electron\dist\electron.exe" "path\to\doomscroll-buddy"
   ```

## Load the Chrome extension

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and pick the `extension` folder
4. Make sure the desktop app is running, then open `instagram.com` in a new tab.

(Chrome's warning "Read your browsing history" comes from the `tabs` permission, which is how the
extension sees tab URLs. Nothing is stored or sent anywhere except `127.0.0.1`.)

Incognito: not covered unless you enable "Allow in Incognito" on the extension's details page.

## Testing without Chrome

With the app running, open a SECOND terminal in the project folder and run `npm run simulate`.
The creature should appear at the top of your screen. If it does, the app works and any problem is on the Chrome side.

## Behaviour details

- **Duplicates:** each tab triggers once, however many events Chrome fires. If several Instagram
  tabs open together, the creature handles them one after another.
- **Safe closing:** the tab is closed only if it's still on Instagram at that moment.
- **App not running:** the tab is left alone (no retry loops).
- **Stuck animation:** a 20-second watchdog closes the tab and hides the overlay anyway.
- **Only the extension can talk to the app:** requests from web pages are rejected.

## Troubleshooting

- **Nothing happens:** is the tray icon there? Open `http://127.0.0.1:47821/ping` in Chrome - you should see `{"ok":true}`.
  Also check `chrome://extensions` → Doomscroll Buddy → "service worker" → Console for errors.
- **Creature lands left/right of the tab** (depends on Chrome version, scaling, number of tabs):
  edit the numbers at the top of `app/geometry.js` (`LEFT_PAD`, `RIGHT_RESERVED`, `FEET_OFFSET`), then restart the app.
  The tab always closes regardless - only the visual landing spot is an estimate.
- **Port already in use:** change `47821` in `app/main.js`/`app/server.js` default, `extension/background.js` and `extension/manifest.json`.
- Run `npm test` to check the logic (15 tests: duplicates, queueing, safe close, app-offline, etc).
