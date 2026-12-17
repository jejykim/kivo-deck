// App-wide state (zustand). The Store is saved to disk shortly after every change;
// it reaches the device only when the user presses "적용".
import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { defaultStore, type OS, type Page, type Preset, type Store } from "./model";

export type Selection =
  | { kind: "keys"; keys: number[] }
  | { kind: "knob"; id: number }
  | { kind: "fader"; id: number }
  | null;

export interface DeviceInfo {
  connected: boolean;
  port: string | null;
  hello: Record<string, any> | null;
}

export interface LogLine { t: number; text: string; kind: "in" | "out" | "err" | "sys" }

interface AppState {
  loaded: boolean;
  store: Store;
  hostOS: OS;
  editOS: OS;
  editSlot: number;
  pageIdx: number;
  selection: Selection;
  device: DeviceInfo;
  devicePage: number;
  pressed: Set<number>;
  faderValues: number[];
  appliedHash: string | null; // hash of the last bundle sent to the device
  draftHash: string | null; // hash of what would be sent now
  log: LogLine[];
  recentApps: string[]; // programs seen in front (for page auto-switch rules)
  update: (fn: (s: Store) => void) => void;
  set: (p: Partial<AppState>) => void;
  addLog: (text: string, kind: LogLine["kind"]) => void;
}

let saveTimer: number | undefined;
let pendingSince = 0;   // when the oldest unsaved change was made
let saveFailed = false;
function saveNow(store: Store) {
  pendingSince = 0;
  invoke("save_store", { json: JSON.stringify(store) })
    .then(() => { saveFailed = false; })
    .catch((e) => {
      // say it once in the log panel: silent failures lose a whole day of edits
      if (!saveFailed) useApp.getState().addLog(`설정 저장 실패: ${e}`, "err");
      saveFailed = true;
    });
}
function scheduleSave(store: Store) {
  clearTimeout(saveTimer);
  // does not rely on the timer alone: a change waiting for 2 s is written by the next edit
  if (pendingSince && Date.now() - pendingSince > 2000) { saveNow(store); return; }
  if (!pendingSince) pendingSince = Date.now();
  saveTimer = window.setTimeout(() => saveNow(store), 400);
}

export const useApp = create<AppState>((set, get) => ({
  loaded: false,
  store: defaultStore(),
  hostOS: "windows",
  editOS: "windows",
  editSlot: 0,
  pageIdx: 0,
  selection: null,
  device: { connected: false, port: null, hello: null },
  devicePage: 0,
  pressed: new Set(),
  faderValues: [-1, -1],
  appliedHash: null,
  draftHash: null,
  log: [],
  recentApps: [],
  update: (fn) => {
    const next = structuredClone(get().store);
    fn(next);
    set({ store: next });
    scheduleSave(next);
  },
  set: (p) => set(p),
  addLog: (text, kind) => set((s) => ({ log: [{ t: Date.now(), text, kind }, ...s.log].slice(0, 400) })),
}));

export async function loadStore() {
  const hostOS = (await invoke<string>("host_os")) as OS;
  let store: Store | null = null;
  let failed = "";
  // a few tries: starting empty by mistake would later overwrite the saved settings
  for (let i = 0; i < 5 && !store; i++) {
    try {
      const json = await invoke<string | null>("load_store");
      if (json) store = JSON.parse(json);
      failed = "";
      if (!json) break;   // no file yet: first run
    } catch (e) {
      failed = String(e);
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  if (failed) {
    // unreadable file: start empty and say so; the file stays as it is until the first edit
    useApp.setState({ hostOS, editOS: hostOS, loaded: true });
    useApp.getState().addLog(`설정 파일을 읽지 못했어요: ${failed}`, "err");
    return;
  }
  if (!store) {
    store = defaultStore();
    if (hostOS === "mac") {
      // first run on a Mac: start with a Mac preset instead
      store.slots.mac[0] = { ...store.slots.windows[0]!, os: "mac" };
      store.slots.windows[0] = null;
    }
    invoke("save_store", { json: JSON.stringify(store) });
  }
  useApp.setState({ store, hostOS, editOS: hostOS, editSlot: store.active[hostOS], loaded: true });
}

// --- selectors
export function editingPreset(s: AppState): Preset | null {
  return s.store.slots[s.editOS][s.editSlot] ?? null;
}
export function editingPage(s: AppState): Page | null {
  const p = editingPreset(s);
  return p ? p.pages[Math.min(s.pageIdx, p.pages.length - 1)] ?? null : null;
}

// Mutates the preset being edited (no-op if the slot is empty)
export function updatePreset(fn: (p: Preset, store: Store) => void) {
  const { editOS, editSlot, update } = useApp.getState();
  update((s) => {
    const p = s.slots[editOS][editSlot];
    if (p) fn(p, s);
  });
}
export function updatePage(fn: (pg: Page, p: Preset) => void) {
  const { pageIdx } = useApp.getState();
  updatePreset((p) => {
    const pg = p.pages[Math.min(pageIdx, p.pages.length - 1)];
    if (pg) fn(pg, p);
  });
}
