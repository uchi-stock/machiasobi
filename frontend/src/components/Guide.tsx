import { useState } from "react";
import { lsGet, lsSet, type Json } from "../api";
import { linesOf, textOf } from "../texts";

const GUIDE_KEY = "machiasobi-guide-seen";

// 遊び方は、初回だけ開いておく。閉じたら、次からは閉じたままにする(いつでも、開き直せる)
export function Guide({ state = null }: { state?: Json | null }) {
  const [open, setOpen] = useState(() => lsGet(GUIDE_KEY) !== "1");
  return (
    <details id="guide" open={open} onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; setOpen(o); if (!o) lsSet(GUIDE_KEY, "1"); }}>
      <summary>{textOf(state, "guideTitle")}</summary>
      <ol>
        {linesOf(state, "guideSteps").map((t, i) => <li key={i}>{t}</li>)}
      </ol>
    </details>
  );
}
