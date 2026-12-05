import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Json } from "../api";
import { askMotion, dynamicAcceleration } from "../motion";
import { correctSfx, roundSfx, shakeSfx, unlockAudio } from "../sfx";

type Room = { members: number; need: number; rounds: number; count: number; done?: boolean };

// 協力(同じ場所の仲間と、同時に振る)。合言葉も開始ボタンも要らない。
// 画面が出たら、すぐ状態を見はじめる。同じスポットで、2秒以内に、必要な人数が振ると、全員が1回ずつ数える
export function CoopPanel({ count, onSolved }: { count: number; onSolved: (s: Json) => void }) {
  const [room, setRoom] = useState<Room | null>(null);
  const [msg, setMsg] = useState("");
  const [pop, setPop] = useState(0);
  const [soloShown, setSoloShown] = useState(false);
  const lastRounds = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const soloTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const motion = useRef<((e: DeviceMotionEvent) => void) | null>(null);
  const finishing = useRef(false);

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (soloTimer.current) clearTimeout(soloTimer.current);
    if (motion.current) window.removeEventListener("devicemotion", motion.current);
    motion.current = null;
  }, []);

  const render = useCallback((r: Room) => {
    setRoom(r);
    if (r.rounds > lastRounds.current) {
      setPop((p) => p + 1);
      roundSfx();
    }
    lastRounds.current = r.rounds;
  }, []);

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    stop();
    for (let i = 0; i < 10; i++) {
      const r = await api("/coop/auto/finish", "POST");
      if (r.correct) {
        correctSfx();
        onSolved(r);
        return;
      }
      await new Promise((ok) => setTimeout(ok, 700));
    }
    finishing.current = false;
    setMsg("もう一度、試してね。");
  }, [stop, onSolved]);

  async function pulse() {
    shakeSfx(1);
    try {
      const r = await api("/coop/auto/pulse", "POST");
      render(r);
      if (r.done) void finish();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  // センサーで振ると、合図を送る。許可が取れていなければ、何もしない(ボタンのタップが、同じ働きをする)
  const listen = useCallback(async () => {
    if (motion.current) return;
    if (!(await askMotion())) return;
    let last = 0;
    motion.current = (e) => {
      const t = Date.now();
      if (dynamicAcceleration(e) > 10 && t - last > 400) {
        last = t;
        void pulse();
      }
    };
    window.addEventListener("devicemotion", motion.current);
  }, []);

  useEffect(() => {
    const poll = async () => {
      try {
        const s = await api("/coop/auto/state", "GET");
        render(s);
        if (s.done) void finish();
      } catch (e) {
        setMsg((e as Error).message);
      }
    };
    void poll();
    timer.current = setInterval(poll, 1000);
    void listen();
    // 仲間がいないとき: 1分たったら、ボタンを出す(ヒントを使い切っている必要がある。サーバーが確かめる)
    soloTimer.current = setTimeout(() => setSoloShown(true), 60000);
    return stop;
  }, [render, finish, listen, stop]);

  return (
    <div id="coop">
      <p id="coop-members" className="mute">
        同じ場所の仲間と、せーの、で同時に振る(2秒以内)。{room ? `いま ${room.members} / ${room.need} 人が振っている` : ""}
      </p>
      <button
        id="coop-go"
        onClick={() => {
          unlockAudio();
          void listen();
          void pulse();
        }}
      >
        せーの!(タップでも、振ったことになる)
      </button>
      {soloShown && (
        <button
          id="coop-solo"
          className="sub"
          onClick={async () => {
            try {
              render(await api("/coop/auto/solo", "POST"));
              setMsg("一人でも、進めるようにした。");
            } catch (e) {
              setMsg((e as Error).message);
            }
          }}
        >
          仲間がいないとき
        </button>
      )}
      <div id="act-count" key={pop} className={pop ? "pop" : ""} aria-live="polite">
        {room?.rounds ?? 0} / {count}
        <small>回、そろった</small>
      </div>
      <p id="coop-msg" className="msg">
        {msg}
      </p>
    </div>
  );
}
