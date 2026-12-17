// PC statuses that status keys follow. "claude": Claude Code is working, reported by its hooks
// through files the Rust side watches (docs/claude-status.md). The board gets {"cmd":"status"}.
import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { useApp } from "./state";

export const useStatus = create<{ claude: boolean }>(() => ({ claude: false }));

let sent = "";
let ticks = 0;

async function poll() {
  let busy = false;
  try { busy = await invoke<boolean>("claude_status"); } catch { /* treated as idle */ }
  if (busy !== useStatus.getState().claude) useStatus.setState({ claude: busy });
  const { device } = useApp.getState();
  if (!device.connected || !device.hello?.status) { sent = ""; return; }
  // also repeated every few seconds: the board forgets it when it restarts
  const sig = `${device.port}:${busy}:${Math.floor(ticks++ / 5)}`;
  if (sig === sent) return;
  sent = sig;
  invoke("send_command", { line: JSON.stringify({ cmd: "status", id: 1, on: busy ? 1 : 0 }) }).catch(() => { sent = ""; });
}

export function startStatus() {
  poll();
  setInterval(poll, 1000);
}
