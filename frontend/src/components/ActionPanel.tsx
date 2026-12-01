import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Json } from "../api";
import { askMotion, dynamicAcceleration } from "../motion";
import { doneSfx, isSoundOn, beep, setSoundOn, shakeSfx, unlockAudio } from "../sfx";

// 進み具合の表示(●が済み、○がこれから)。数える前は、メッセージだけを出す
function progressText(shown: number | null, total: number, note: string): string {
  if (shown === null) return note;
  return "●".repeat(shown) + "○".repeat(Math.max(0, total - shown)) + (note ? " " + note : "");
}

export type Action = { type: "shake" | "still"; count?: number; seconds?: number; prompt?: string; players?: number };

// 動作で進む出題(振る・じっとする)。センサーが使えないときは、タップで代替する
export function ActionPanel({ action, onSolved }: { action: Action; onSolved: (s: Json) => void }) {
  const total = (action.type === "shake" ? action.count : action.seconds) ?? 0;
  const [shown, setShown] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [started, setStarted] = useState(false);
  const [showTap, setShowTap] = useState(false);
  const [sound, setSound] = useState(isSoundOn());
  const [pop, setPop] = useState(0);
  const stopRef = useRef<() => void>(() => {});
  const tapRef = useRef<() => void>(() => {});

  const stop = useCallback(() => stopRef.current(), []);
  useEffect(() => stop, [stop]);

  const draw = useCallback((n: number) => {
    setShown(Math.min(n, total));
    setPop((p) => p + 1); // 数が変わるたびに、ぽんと跳ねる
  }, [total]);

  async function run(useSensor: boolean) {
    stop();
    await api("/action", "POST", { phase: "start" });
    let count = 0;
    let last = 0;
    let stillSince = Date.now();
    let finished = false;
    let gotEvent = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    let probe: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      window.removeEventListener("devicemotion", onMotion);
      if (timer) clearInterval(timer);
      if (probe) clearTimeout(probe);
    };
    const finish = async () => {
      if (finished) return;
      finished = true;
      cleanup();
      for (let i = 0; i < 12; i++) {
        // サーバーの経過時間の判定に、少し足りないときは、待って再試行する
        const r = await api("/action", "POST", { phase: "done" });
        if (r.correct) {
          doneSfx();
          onSolved(r);
          return;
        }
        await new Promise((ok) => setTimeout(ok, 500));
      }
      setNote("もう一度、試してね。");
      setStarted(false);
    };
    const tickStill = () => {
      const sec = Math.floor((Date.now() - stillSince) / 1000);
      draw(sec);
      if (sec >= total) void finish();
    };
    const onShakeCount = () => {
      count++;
      shakeSfx(count);
      draw(count);
      if (count >= total) void finish();
    };
    function onMotion(e: DeviceMotionEvent) {
      gotEvent = true;
      const dyn = dynamicAcceleration(e);
      const now = Date.now();
      if (action.type === "shake") {
        if (dyn > 10 && now - last > 250) {
          last = now;
          onShakeCount();
        }
      } else {
        if (dyn > 1.5) stillSince = now;
        tickStill();
      }
    }
    stopRef.current = cleanup;
    draw(0);
    setStarted(true);
    if (useSensor) {
      window.addEventListener("devicemotion", onMotion);
      // しばらくセンサーの値が来なければ、タップでの代替を出す
      probe = setTimeout(() => {
        if (!gotEvent) {
          setNote("センサーが反応しない。タップで進めよう。");
          setShowTap(true);
        }
      }, 2500);
      if (action.type === "still") setShowTap(true);
    } else if (action.type === "still") {
      stillSince = Date.now();
      timer = setInterval(tickStill, 500);
    } else {
      setShowTap(true);
    }
    // タップでの代替: 振る=1回タップで1回、じっとする=タイマー
    tapRef.current = () => {
      unlockAudio();
      if (action.type === "shake") {
        if (Date.now() - last > 250) {
          last = Date.now();
          onShakeCount();
        }
      } else if (!timer) {
        stillSince = Date.now();
        timer = setInterval(tickStill, 500);
        setShowTap(false);
      }
    };
  }

  async function onStart() {
    unlockAudio(); // ユーザー操作の中で、await より前に、音を解錠する
    const ok = await askMotion();
    if (!ok) setNote("センサーが使えない。タップで進めよう。");
    try {
      await run(ok);
    } catch (e) {
      setNote((e as Error).message);
    }
    if (!ok) setShowTap(true);
  }

  const unit = action.type === "shake" ? " 回" : " 秒";
  return (
    <>
      <div id="act-count" key={pop} className={pop ? "pop" : ""} aria-live="polite">
        {shown === null ? "" : `${shown} / ${total}${unit}`}
      </div>
      <p id="act-progress" className="bottle">
        {progressText(shown, total, note)}
      </p>
      <button
        id="act-sound"
        className="sub"
        onClick={() => {
          const next = !sound;
          setSound(next);
          setSoundOn(next);
          if (next) {
            unlockAudio();
            beep(660, 0.1, "sine", 0.2);
          }
        }}
      >
        {sound ? "🔊 音: オン" : "🔇 音: オフ"}
      </button>
      {!started && (
        <button id="act-start" onClick={onStart}>
          はじめる
        </button>
      )}
      {showTap && (
        <button id="act-tap" className="sub" onClick={() => tapRef.current()}>
          センサーを使わず、タップで進める
        </button>
      )}
    </>
  );
}
