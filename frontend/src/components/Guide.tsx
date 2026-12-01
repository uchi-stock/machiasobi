import { useState } from "react";
import { lsGet, lsSet } from "../api";

const GUIDE_KEY = "machiasobi-guide-seen";

// 遊び方は、初回だけ開いておく。閉じたら、次からは閉じたままにする(いつでも、開き直せる)
export function Guide() {
  const [open, setOpen] = useState(() => lsGet(GUIDE_KEY) !== "1");
  return (
    <details id="guide" open={open} onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; setOpen(o); if (!o) lsSet(GUIDE_KEY, "1"); }}>
      <summary>気配の聞き方</summary>
      <ol>
        <li>役を選び、記憶の聴き手になる。</li>
        <li>気配の濃いほうへ、歩く。地図は、ない。</li>
        <li>着いたら、立ち止まって、謎を解く。</li>
        <li>記憶が集まったら、「千の釜」へ。</li>
      </ol>
    </details>
  );
}
