// Runs automatically before `npm start`.
// Newer npm versions can block Electron's install script, which leaves the
// Electron program undownloaded. This downloads it if it's missing.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const dir = path.join(__dirname, "..", "node_modules", "electron");
if (!fs.existsSync(dir)) {
  console.error("Electron is not installed. Run:  npm install");
  process.exit(1);
}
if (!fs.existsSync(path.join(dir, "path.txt"))) {
  console.log("Downloading Electron (first run only, may take a minute)...");
  execFileSync(process.execPath, [path.join(dir, "install.js")], { stdio: "inherit" });
}
