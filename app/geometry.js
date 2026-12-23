// Estimates where an Instagram tab sits on screen.
// Chrome gives extensions the window rectangle and the tab's index, but not the
// pixel position of the tab itself, so we estimate it. If the creature lands a
// bit left/right of the real tab on your machine, tweak these numbers.

const CFG = {
  LEFT_PAD: 12,         // space before the first tab
  RIGHT_RESERVED: 200,  // window buttons + new-tab / tab-search buttons
  TAB_MAX: 240,         // widest a tab ever gets
  TAB_MIN: 40,          // narrowest tab
  FEET_OFFSET: 46,      // creature's feet sit this far below the window top
  CHAR_H: 64,           // creature sprite height (must match overlay.css)
};

function computeTarget(win, index, tabCount) {
  const count = Math.max(1, tabCount);
  const strip = Math.max(100, win.width - CFG.LEFT_PAD - CFG.RIGHT_RESERVED);
  const tabW = Math.min(CFG.TAB_MAX, Math.max(CFG.TAB_MIN, strip / count));
  const x = win.left + CFG.LEFT_PAD + index * tabW + tabW / 2;
  // Never put the feet so high that the head leaves the screen.
  const feetY = Math.max(win.top + CFG.FEET_OFFSET, CFG.CHAR_H + 4);
  return { x: Math.round(x), feetY: Math.round(feetY) };
}

module.exports = { computeTarget, CFG };
