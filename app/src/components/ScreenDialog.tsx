// "화면 맞춤": the rubber under the acrylic keys hides part of the screen, so key pictures are drawn
// only inside the visible area set here (model.ts ScreenLayout, render.ts layoutRect). The board
// outlines the areas while this is open (fw 0.3.5+), and the bundle is sent again on close.
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { COLS, KEY_COUNT, ROWS, SCREEN_H, SCREEN_W, defaultScreen, screenOf, type ScreenLayout } from "../model";
import { layoutRect } from "../render";
import { useApp } from "../state";
import { applyToDevice } from "../sync";
import { Modal } from "./Modal";

const DEFAULT_SCREEN = defaultScreen();

const send = (cmd: Record<string, unknown>) => invoke("send_command", { line: JSON.stringify(cmd) });

const OUTER: { key: "top" | "bottom" | "left" | "right" | "gapX" | "gapY"; label: string }[] = [
  { key: "top", label: "위 여백" },
  { key: "bottom", label: "아래 여백" },
  { key: "left", label: "왼쪽 여백" },
  { key: "right", label: "오른쪽 여백" },
  { key: "gapX", label: "키 사이 (가로)" },
  { key: "gapY", label: "키 사이 (세로)" },
];
const ADJ: { key: "dx" | "dy" | "dw" | "dh"; label: string }[] = [
  { key: "dx", label: "← 왼쪽 / 오른쪽 →" },
  { key: "dy", label: "↑ 위 / 아래 ↓" },
  { key: "dw", label: "너비" },
  { key: "dh", label: "높이" },
];

export function ScreenDialog({ onClose }: { onClose: () => void }) {
  const update = useApp((s) => s.update);
  const device = useApp((s) => s.device);
  // select the stored object itself: building a default inside the selector re-renders forever
  const stored = useApp((s) => s.store.settings.screen);
  const screen = stored ?? DEFAULT_SCREEN;
  const onBoard = device.connected && !!device.hello?.layout;
  const [selected, setSelected] = useState<number | null>(null);
  const before = useRef(JSON.stringify(screen));
  const canvas = useRef<HTMLCanvasElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const set = (fn: (s: ScreenLayout) => void) => update((st) => {
    const s = structuredClone(screenOf(st.settings));
    fn(s);
    st.settings.screen = s;
  });

  // the board shows the key areas while this is open
  useEffect(() => {
    if (!onBoard) return;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = Array.from({ length: KEY_COUNT }, (_, k) => { const q = layoutRect(k, screen); return [q.x, q.y, q.w, q.h]; });
      send({ cmd: "screen.test", r }).catch(() => {});
    }, 150);
  }, [onBoard, JSON.stringify(screen)]);

  useEffect(() => {
    const g = canvas.current!.getContext("2d")!;
    g.fillStyle = "#000";
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    g.strokeStyle = "#ffffff25";
    for (let c = 1; c < COLS; c++) { g.beginPath(); g.moveTo((c * SCREEN_W) / COLS, 0); g.lineTo((c * SCREEN_W) / COLS, SCREEN_H); g.stroke(); }
    for (let r = 1; r < ROWS; r++) { g.beginPath(); g.moveTo(0, (r * SCREEN_H) / ROWS); g.lineTo(SCREEN_W, (r * SCREEN_H) / ROWS); g.stroke(); }
    for (let k = 0; k < KEY_COUNT; k++) {
      const q = layoutRect(k, screen);
      g.fillStyle = k === selected ? "#4f8cff66" : "#2a3446";
      g.fillRect(q.x, q.y, q.w, q.h);
      g.strokeStyle = k === selected ? "#4f8cff" : "#ffffffaa";
      g.lineWidth = k === selected ? 2 : 1;
      g.strokeRect(q.x + 0.5, q.y + 0.5, q.w - 1, q.h - 1);
      g.fillStyle = "#fff";
      g.font = "bold 16px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(k + 1), q.x + q.w / 2, q.y + q.h / 2);
    }
  }, [JSON.stringify(screen), selected]);

  const pick = (e: React.MouseEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * SCREEN_W, y = ((e.clientY - r.top) / r.height) * SCREEN_H;
    const k = Array.from({ length: KEY_COUNT }, (_, i) => i).find((i) => {
      const q = layoutRect(i, screen);
      return x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h;
    });
    setSelected(k ?? null);
  };

  const close = () => {
    if (onBoard) send({ cmd: "screen.test", r: [] }).catch(() => {});
    // the key pictures and areas live in the bundle
    if (JSON.stringify(screenOf(useApp.getState().store.settings)) !== before.current) setTimeout(() => applyToDevice(), 0);
    onClose();
  };

  const adj = selected === null ? null : screen.adj[selected];

  return (
    <Modal title="화면 맞춤" onClose={close} wide>
      <p className="muted small">
        아크릴 키 아래 고무판이 가리는 만큼 여백을 주면, 키 그림이 보이는 곳 안에만 그려져요.
        {onBoard ? " 이 창이 열려 있는 동안 보드 화면에 키 영역이 노란 테두리와 번호로 보여요. 테두리가 고무판 바로 안쪽에 오도록 맞추세요." : " 펌웨어 0.3.5 이상인 보드를 연결하면 보드 화면에서 영역을 보며 맞출 수 있어요."}
      </p>
      <canvas ref={canvas} className="screenmap" width={SCREEN_W} height={SCREEN_H} onClick={pick} />

      <h4>전체</h4>
      <div className="screen-grid">
        {OUTER.map((o) => (
          <label className="field" key={o.key}>
            <span>{o.label}: <b>{screen[o.key]}px</b></span>
            <input type="range" min={0} max={40} value={screen[o.key]} onChange={(e) => set((s) => { s[o.key] = Number(e.target.value); })} />
          </label>
        ))}
      </div>

      <h4>키 하나만 고치기</h4>
      {adj === null || selected === null
        ? <p className="muted small">위 그림에서 키를 누르면 그 키만 옮기거나 크기를 바꿀 수 있어요.</p>
        : (
          <>
            <div className="screen-grid">
              {ADJ.map((a) => (
                <div className="field" key={a.key}>
                  <span>{selected + 1}번 {a.label}: <b>{adj[a.key] > 0 ? "+" : ""}{adj[a.key]}px</b></span>
                  <div className="row">
                    <button onClick={() => set((s) => { s.adj[selected][a.key] -= 1; })}>−1</button>
                    <button onClick={() => set((s) => { s.adj[selected][a.key] += 1; })}>+1</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="row"><button onClick={() => set((s) => { s.adj[selected] = { dx: 0, dy: 0, dw: 0, dh: 0 }; })}>{selected + 1}번 되돌리기</button></div>
          </>
        )}

      <h4>누른 키 표시 (보드 화면)</h4>
      <div className="row">
        <label className="field grow">
          <span>테두리 두께: <b>{screen.pressWidth === 0 ? "표시 안 함" : `${screen.pressWidth}px`}</b></span>
          <input type="range" min={0} max={10} value={screen.pressWidth} onChange={(e) => set((s) => { s.pressWidth = Number(e.target.value); })} />
        </label>
        <label className="field">
          <span>색</span>
          <input type="color" value={screen.pressColor} onChange={(e) => set((s) => { s.pressColor = e.target.value; })} />
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={screen.pressFx !== false} onChange={(e) => set((s) => { s.pressFx = e.target.checked; })} />
        누른 자리에서 물결이 퍼지는 효과 (움직이는 이미지 위의 키는 테두리만)
      </label>
      <p className="muted small">누르는 동안 키의 보이는 영역 안쪽에 테두리를 그려요. 창을 닫으면 "보드에 적용"이 자동으로 실행돼요.</p>

      <div className="row">
        <button onClick={() => update((st) => { st.settings.screen = defaultScreen(); })}>전부 처음으로</button>
        <div className="spacer" />
        <button className="primary" onClick={close}>닫기</button>
      </div>
    </Modal>
  );
}
