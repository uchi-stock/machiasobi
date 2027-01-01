import { useEffect, useState } from "react";
import { API, api, type Json } from "../api";
import { getSpeechRec } from "../hooks";
import { correctSfx, unlockAudio } from "../sfx";
import { ActionPanel, type Action } from "./ActionPanel";
import { CoopPanel } from "./CoopPanel";
import { StreetViewPast } from "./StreetViewPast";
import { StreetViewLink } from "./StreetViewLink";

type Msg = { text: string; ng: boolean };

// 「u/<id>」は、運営画面で登録した画像(APIが配る)。「img/…」は、サイトのルートの画像
// (この画面は /next/ にあるため、ひとつ上から読む)。それ以外は、httpsのURL
function imageSrc(image: string | null): string | null {
  if (!image) return null;
  if (/^u\/[a-f0-9]{16}$/.test(image)) return API + "/img/" + image.slice(2);
  return image.startsWith("img/") ? new URL("../" + image, document.baseURI).href : image;
}

// 声で答える(ブラウザの音声認識)。対応していない環境では、ボタンを出さない
function useVoice(setAns: (t: string) => void, setMsg: (m: Msg) => void) {
  const Rec = getSpeechRec();
  const [listening, setListening] = useState(false);
  function start() {
    if (!Rec) return;
    try {
      const rec = new Rec();
      rec.lang = "ja-JP";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        const t = e.results[0][0].transcript.replace(/[。、．，.,\s]/g, "");
        setAns(t);
        setMsg({ text: `「${t}」と聞こえた。合っていたら、「答える」を押してね。`, ng: false });
      };
      rec.onerror = () => setMsg({ text: "うまく聞き取れなかった。文字で入力してね。", ng: true });
      rec.onend = () => setListening(false);
      setListening(true);
      setMsg({ text: "聞いています…", ng: false });
      rec.start();
    } catch {
      setMsg({ text: "この端末では、声での入力が使えない。文字で入力してね。", ng: false });
    }
  }
  return { supported: Boolean(Rec), listening, start };
}

function ActionBox({ action, spotName, onSolved }: { action: Action; spotName: string; onSolved: (s: Json) => void }) {
  const coop = (action.players ?? 0) >= 2;
  const prompt = action.prompt || (action.type === "shake" ? "スマホを振ろう" : "じっと耳を澄まそう");
  return (
    <div id="act">
      <p id="act-prompt">{prompt}</p>
      {coop ? <CoopPanel count={action.count ?? 0} onSolved={onSolved} /> : <ActionPanel key={spotName} action={action} onSolved={onSolved} />}
    </div>
  );
}

export function Riddle({ r, role, onSolved }: { r: Json; role: string; onSolved: (s: Json) => void }) {
  const [ans, setAns] = useState("");
  const [msg, setMsg] = useState<Msg>({ text: "", ng: false });
  const [hints, setHints] = useState<string[]>(r.hints || []);
  const [others, setOthers] = useState("");
  const voice = useVoice(setAns, setMsg);
  const action: Action | null = r.action || null;
  useEffect(() => { setHints(r.hints || []); }, [r.hints]);

  async function submit() {
    unlockAudio(); // ユーザー操作の中で、await より前に、音を解錠する
    try {
      const res = await api("/answer", "POST", { answer: ans });
      if (!res.correct) return setMsg({ text: "違うようだ。もう一度。", ng: true });
      setAns("");
      correctSfx();
      onSolved(res);
    } catch (e) { setMsg({ text: (e as Error).message, ng: false }); }
  }
  async function hint() {
    try {
      const h = await api("/hint", "POST");
      setHints(h.hints);
      // ヒントを使い切ったら、ほかの役の手がかりも見える(仲間がいなくても、一人で進めるように)
      setOthers((h.others || []).length ? "もう一人の聴き手の声: " + h.others.map((o: { text: string }) => o.text).join(" ／ ") : "");
      setMsg({ text: h.more ? "" : "ヒントは、ここまで。", ng: false });
    } catch (e) { setMsg({ text: (e as Error).message, ng: false }); }
  }
  const imgSrc = imageSrc(r.image);
  return (
    <div id="riddle">
      <p id="intro" className="mute">{r.intro}</p>
      <p id="q">{r.question}</p>
      {imgSrc && <img id="qimg" src={imgSrc} alt={r.imageAlt || ""} style={{ width: "100%", borderRadius: 10, margin: "8px 0" }} />}
      {r.streetView && (r.streetView.key
        ? <StreetViewPast lat={r.streetView.lat} lng={r.streetView.lng} apiKey={r.streetView.key} />
        : <StreetViewLink lat={r.streetView.lat} lng={r.streetView.lng} />)}
      {action && <ActionBox action={action} spotName={r.spotName} onSolved={onSolved} />}
      <p id="role-hint" className="mute">{r.roleHint ? `（${role}だけに見える手がかり）${r.roleHint}` : ""}</p>
      {!(action && !r.textAnswer) && (
        <div id="answer-box">
          <input id="ans" aria-label="答え" placeholder="答えを入力" autoComplete="off" value={ans} onChange={(e) => setAns(e.target.value)} />
          <button id="submit" onClick={submit}>答える</button>
          {voice.supported && <button id="voice" className="sub" disabled={voice.listening} onClick={voice.start}>🎤 声で答える</button>}
        </div>
      )}
      <button id="hintbtn" className="sub" onClick={hint}>ヒントを見る</button>
      <p id="hints" className="mute">{hints.join(" ／ ")}</p>
      <p id="others" className="mute">{others}</p>
      <p id="msg" className={"msg" + (msg.ng ? " ng" : "")}>{msg.text}</p>
    </div>
  );
}
