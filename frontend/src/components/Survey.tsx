import { useRef, useState } from "react";
import { api } from "../api";

// 体験後の1タップ2問。答えるのは任意で、1人1回。個人は、特定されない
const SURVEY: [string, string][] = [["again", "また、街を歩きたい？"], ["learned", "知らなかった街の話は、あった？"]];

export function Survey() {
  const [step, setStep] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const answers = useRef<Record<string, boolean>>({});
  async function answer(v: boolean) {
    answers.current[SURVEY[step][0]] = v;
    if (step + 1 < SURVEY.length) { setStep(step + 1); return; }
    try { await api("/survey", "POST", answers.current); setMsg("ありがとう。"); }
    catch (e) { setMsg((e as Error).message); }
  }
  const finished = msg === "ありがとう。";
  return (
    <div id="survey">
      <p id="survey-q" className="mute">{msg ?? SURVEY[step][1]}</p>
      {!finished && (
        <div style={{ display: "flex", gap: 8 }}>
          <button id="sv-yes" className="sub" onClick={() => answer(true)}>はい</button>
          <button id="sv-no" className="sub" onClick={() => answer(false)}>いいえ</button>
        </div>
      )}
    </div>
  );
}
