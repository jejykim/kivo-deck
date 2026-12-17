// Claude Code hook for the Kivo Deck "Claude 상태 키" (see docs/claude-status.md).
//   node claude-hook.js busy   -> this session is working
//   node claude-hook.js idle   -> this session finished its turn
// One file per session in ~/.claude/kivo-deck/busy; the Kivo Deck app shows "working" while any exists.
const fs = require("fs"), path = require("path"), os = require("os");
const dir = path.join(os.homedir(), ".claude", "kivo-deck", "busy");
let done = false;
function run(input) {
  if (done) return;
  done = true;
  let id = "session";
  try { id = String(JSON.parse(input).session_id || id).replace(/[^\w-]/g, ""); } catch { /* no input */ }
  const file = path.join(dir, id);
  try {
    if (process.argv[2] === "busy") { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, String(Date.now())); }
    else fs.rmSync(file, { force: true });
  } catch { /* never block Claude */ }
  process.exit(0);
}
let text = "";
process.stdin.on("data", (d) => (text += d)).on("end", () => run(text));
setTimeout(() => run(text), 1000);
