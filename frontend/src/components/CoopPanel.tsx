import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Json } from "../api";
import { askMotion, dynamicAcceleration } from "../motion";
import { correctSfx, roundSfx, shakeSfx, unlockAudio } from "../sfx";

type Room = { code: string; members: number; need: number; rounds: number; count: number; done?: boolean };

// 協力(複数人で、同時に振る)。合言葉でペアになり、1秒ごとに状態を見る
export function CoopPanel({ count, onSolved }: { count: number; onSolved: (s: Json) => void }) {
  const [room, setRoom] = useState<Room | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [rounds, setRounds] = useState(0);
  const [pop, setPop] = useState(0);
  const [soloShown, setSoloShown] = useState(false);
  const lastRounds = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const soloTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const motion = useRef<((e: DeviceMotionEvent) => void) | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (soloTimer.current) clearTimeout(soloTimer.current);
    if (motion.current) window.removeEventListener("devicemotion", motion.current);
    motion.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const render = useCallback((r: Room) => {
    setRoom(r);
    setRounds(r.rounds);
    if (r.rounds > lastRounds.current) {
      setPop((p) => p + 1);
      roundSfx();
    }
    lastRounds.current = r.rounds;
  }, []);

  async function pulse() {
    shakeSfx(1);
    try {
      render(await api("/coop/pulse", "POST"));
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function finish() {
    stop();
    for (let i = 0; i < 10; i++) {
      const r = await api("/coop/finish", "POST");
      if (r.correct) {
        correctSfx();
        onSolved(r);
        return;
      }
      await new Promise((ok) => setTimeout(ok, 700));
    }
    setMsg("もう一度、試してね。");
  }

  function enter(r: Room, motionOk: boolean) {
    lastRounds.current = 0;
    render(r);
    setMsg("");
    timer.current = setInterval(async () => {
      try {
        const s = await api("/coop/state", "GET");
        render(s);
        if (s.done) void finish();
      } catch (e) {
        stop();
        setMsg((e as Error).message);
        setRoom(null);
      }
    }, 1000);
    if (motionOk) {
      // センサーで、振ると、合図を送る(タップでも、同じ)
      let last = 0;
      motion.current = (e) => {
        const t = Date.now();
        if (dynamicAcceleration(e) > 10 && t - last > 400) {
          last = t;
          void pulse();
        }
      };
      window.addEventListener("devicemotion", motion.current);
    }
    // 仲間がいないとき: 1分たったら、ボタンを出す(ヒントを使い切っている必要がある。サーバーが確かめる)
    setSoloShown(false);
    soloTimer.current = setTimeout(() => setSoloShown(true), 60000);
  }

  async function join(path: string, body?: unknown) {
    unlockAudio();
    const motionPromise = askMotion(); // iPhoneの許可は、操作の中で、すぐに求める
    try {
      const ok = await motionPromise;
      enter(await api(path, "POST", body), ok);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <div id="coop">
      {!room ? (
        <div id="coop-lobby">
          <p className="mute">一人では、開かない。仲間と、この場所に集まって、合言葉でつながろう。</p>
          <button id="coop-open" onClick={() => join("/coop/open")}>
            合言葉をつくって、仲間を待つ
          </button>
          <input
            id="coop-code"
            aria-label="仲間の合言葉"
            placeholder="仲間の合言葉(4けた)"
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button id="coop-join" className="sub" onClick={() => join("/coop/join", { code: code.trim() })}>
            合言葉で、仲間に加わる
          </button>
        </div>
      ) : (
        <div id="coop-room">
          <p id="coop-code-show" className="bottle">
            合言葉 {room.code}
          </p>
          <p id="coop-members" className="mute">
            仲間 {room.members} / {room.need} 人{room.members < room.need ? "(待っています)" : ""}
          </p>
          <p className="mute">全員が、せーの、で同時に振る(2秒以内)。</p>
          <button
            id="coop-go"
            onClick={() => {
              unlockAudio();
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
                  render(await api("/coop/solo", "POST"));
                  setMsg("一人でも、進めるようにした。");
                } catch (e) {
                  setMsg((e as Error).message);
                }
              }}
            >
              仲間がいないとき
            </button>
          )}
        </div>
      )}
      <div id="act-count" key={pop} className={pop ? "pop" : ""} aria-live="polite">
        {rounds} / {count}
        <small>回、そろった</small>
      </div>
      <p id="coop-msg" className="msg">
        {msg}
      </p>
    </div>
  );
}
