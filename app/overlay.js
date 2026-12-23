// Runs the whole animation for one Instagram tab:
// walk in -> pounce on the tab (tab closes) -> happy -> walk away -> done.

const buddyEl = document.getElementById("buddy");
const flip = document.getElementById("flip");

const SPEED = 420; // pixels per second
const SIZE = 64;
const SLAM_AT = 505; // ms after pounce starts when the creature lands (matches CSS)
const POUNCE_MS = 700;
const HAPPY_HOLD_MS = 450;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const setX = (x) => (buddyEl.style.transform = `translate3d(${x - SIZE / 2}px, 0, 0)`);
const setClass = (name, on) => document.body.classList.toggle(name, on);

function walk(from, to) {
  return new Promise((resolve) => {
    flip.classList.toggle("left", to < from);
    setClass("walking", true);
    const duration = (Math.abs(to - from) / SPEED) * 1000;
    const t0 = performance.now();
    // A timer (not requestAnimationFrame) so the walk always finishes even if
    // the window isn't being painted.
    const timer = setInterval(() => {
      const p = duration === 0 ? 1 : Math.min(1, (performance.now() - t0) / duration);
      setX(from + (to - from) * p);
      if (p >= 1) {
        clearInterval(timer);
        setClass("walking", false);
        resolve();
      }
    }, 16);
  });
}

async function run(job) {
  // reset
  setClass("happy", false);
  setClass("pounce", false);
  buddyEl.style.top = job.feetY - SIZE + "px";
  setX(job.startX);

  // 1. walk to the tab
  await walk(job.startX, job.targetX);
  await sleep(180); // little pause: "found it!"

  // 2. pounce. The tab closes at the moment of the slam.
  setClass("pounce", true); // keeps facing the direction it walked in
  await sleep(SLAM_AT);
  setClass("happy", true);
  window.buddy.reached();
  await sleep(POUNCE_MS - SLAM_AT + HAPPY_HOLD_MS);
  setClass("pounce", false);

  // 3. walk away the way we came, then vanish
  await walk(job.targetX, job.exitX);
  window.buddy.finished();
}

window.buddy.onRun((job) => {
  console.log("animation started");
  run(job)
    .catch((err) => {
      console.log("animation error: " + err);
      window.buddy.finished(); // never get stuck
    })
    .then(() => console.log("animation done"));
});
window.addEventListener("error", (e) => console.log("page error: " + e.message));
