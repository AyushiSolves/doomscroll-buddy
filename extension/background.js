// Doomscroll Buddy - extension side.
// Job: notice Instagram tabs, tell the desktop app, and close the tab when the
// app says the creature has reached it.

const SERVER_URL = "http://127.0.0.1:47821/instagram";

// Tab ids we have already handled. Chrome fires many events per page load
// (created, loading, url change, complete...) - this set makes sure each
// Instagram tab triggers the creature only ONCE.
const handled = new Set();

function isInstagram(url) {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return host === "instagram.com" || host.endsWith(".instagram.com");
  } catch {
    return false;
  }
}

async function handle(tab) {
  if (!tab || tab.id == null || handled.has(tab.id)) return;
  handled.add(tab.id);

  try {
    const win = await chrome.windows.get(tab.windowId);
    const siblings = await chrome.tabs.query({ windowId: tab.windowId });

    // This request is held open by the app until the creature reaches the tab,
    // so when it returns we can close the tab at exactly the right moment.
    const res = await fetch(SERVER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tabId: tab.id,
        index: tab.index,
        tabCount: siblings.length,
        window: {
          left: win.left,
          top: win.top,
          width: win.width,
          height: win.height,
          state: win.state,
        },
      }),
    });
    const answer = await res.json();
    if (!answer.close) return;

    // Safety: only close it if it is STILL an Instagram tab (you may have
    // navigated away while the creature was walking).
    const current = await chrome.tabs.get(tab.id).catch(() => null);
    if (current && isInstagram(current.url || current.pendingUrl)) {
      await chrome.tabs.remove(tab.id);
    }
  } catch (err) {
    // Desktop app not running (or similar). Leave the tab alone; it stays in
    // `handled` for 3 seconds so we don't retry in a tight loop.
    console.warn("Doomscroll Buddy: could not reach the desktop app.", err);
    // Allow a retry a few seconds later (e.g. the app was still starting).
    setTimeout(() => handled.delete(tab.id), 3000);
  }
}

chrome.tabs.onCreated.addListener((tab) => {
  if (isInstagram(tab.pendingUrl || tab.url)) handle(tab);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const url = changeInfo.url || tab.url || tab.pendingUrl;
  if (isInstagram(url)) {
    handle(tab);
  } else if (changeInfo.url) {
    // Tab navigated away from Instagram: allow it to trigger again later.
    handled.delete(tabId);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => handled.delete(tabId));

// Catch Instagram tabs that were already open when the extension (re)loaded
// or when Chrome started.
async function scanOpenTabs() {
  const all = await chrome.tabs.query({});
  for (const tab of all) {
    if (isInstagram(tab.url || tab.pendingUrl)) handle(tab);
  }
}
chrome.runtime.onInstalled.addListener(scanOpenTabs);
chrome.runtime.onStartup.addListener(scanOpenTabs);
