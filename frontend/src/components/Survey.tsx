import { useRef, useState } from "react";
import { api } from "../api";

// 体験後の1タップ2問と、任意の3問（同行者・住まい・来た目的）。答えるのは任意で、1人1回。個人は、特定されない
const SURVEY: [string, string][] = [["again", "また、街を歩きたい？"], ["learned", "知らなかった街の話は、あった？"]];
const PROFILE: { key: string; q: string; options: [string, string][] }[] = [
  { key: "companion", q: "だれと来た？", options: [["alone", "一人"], ["family", "家族と"], ["friends", "友だちと"], ["other", "その他"]] },
  { key: "area", q: "住まいは？", options: [["near", "仙川の近く"], ["city", "市内"], ["outside", "市外"]] },
  { key: "purpose", q: "来たきっかけは？", options: [["festival", "祭りのついで"], ["puzzle", "謎解きが目的"], ["shop", "店に用事があった"], ["other", "その他"]] },
];
const THANKS = "ありがとう。";

export function Survey() {
  const [step, setStep] = useState(0); // 0..1: はい・いいえ、2: 続きの案内、3..5: 任意の3問
  const [msg, setMsg] = useState<string | null>(null);
  const answers = useRef<Record<string, boolean | string>>({});
  async function send() {
    try { await api("/survey", "POST", answers.current); setMsg(THANKS); }
    catch (e) { setMsg((e as Error).message); }
  }
  function yesNo(v: boolean) {
    answers.current[SURVEY[step][0]] = v;
    setStep(step + 1);
  }
  function choose(value: string | null) {
    const p = PROFILE[step - 3];
    if (value) answers.current[p.key] = value;
    if (step - 3 + 1 < PROFILE.length) setStep(step + 1);
    else void send();
  }
  const finished = msg === THANKS;
  const profile = step >= 3 ? PROFILE[step - 3] : null;
  let question = "あと3問だけ、聞いてもいい？（答えなくても、だいじょうぶ）";
  if (step < SURVEY.length) question = SURVEY[step][1];
  else if (profile) question = profile.q;
  return (
    <div id="survey">
      <p id="survey-q" className="mute">{msg ?? question}</p>
      {!finished && step < SURVEY.length && (
        <div style={{ display: "flex", gap: 8 }}>
          <button id="sv-yes" className="sub" onClick={() => yesNo(true)}>はい</button>
          <button id="sv-no" className="sub" onClick={() => yesNo(false)}>いいえ</button>
        </div>
      )}
      {!finished && step === SURVEY.length && (
        <div style={{ display: "flex", gap: 8 }}>
          <button id="sv-more" className="sub" onClick={() => setStep(3)}>答える</button>
          <button id="sv-end" className="sub" onClick={() => void send()}>ここで終わる</button>
        </div>
      )}
      {!finished && profile && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {profile.options.map(([v, label]) => <button key={v} className="sub" onClick={() => choose(v)}>{label}</button>)}
          <button className="sub" onClick={() => choose(null)}>答えない</button>
        </div>
      )}
    </div>
  );
}
