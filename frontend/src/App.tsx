import { useCallback, useRef, useState } from "react";
import { API, api, lsGet, lsSet, type Json } from "./api";
import { ActionPanel, type Action } from "./components/ActionPanel";
import { CoopPanel } from "./components/CoopPanel";
import { Radar } from "./components/Radar";
import { getSpeechRec, useGeo, useLiff, useMemories, useShop, type Pos } from "./hooks";
import { useEffect } from "react";
import { vibrate } from "./sfx";
import { buildShareMessage } from "./share";

const ACK_KEY = "machiasobi-ack";
const GUIDE_KEY = "machiasobi-guide-seen";
const SURVEY: [string, string][] = [["again", "また、街を歩きたい？"], ["learned", "知らなかった街の話は、あった？"]];

type Loc = Json | null;

function Guide() {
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

function Survey({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const answers = useRef<Record<string, boolean>>({});
  async function answer(v: boolean) {
    answers.current[SURVEY[step][0]] = v;
    if (step + 1 < SURVEY.length) { setStep(step + 1); return; }
    try { await api("/survey", "POST", answers.current); setMsg("ありがとう。"); onDone(); }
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

function Riddle({ r, role, onSolved, setMsgTop }: { r: Json; role: string; onSolved: (s: Json) => void; setMsgTop: (m: string) => void }) {
  const [ans, setAns] = useState("");
  const [msg, setMsg] = useState({ text: "", ng: false });
  const [hints, setHints] = useState<string[]>(r.hints || []);
  const [others, setOthers] = useState("");
  const [listening, setListening] = useState(false);
  const Rec = getSpeechRec();
  const action: Action | null = r.action || null;
  const coop = Boolean(action && (action.players ?? 0) >= 2);
  useEffect(() => { setHints(r.hints || []); }, [r.hints]);

  async function submit() {
    try {
      const res = await api("/answer", "POST", { answer: ans });
      if (res.correct) { setAns(""); vibrate(200); onSolved(res); }
      else setMsg({ text: "違うようだ。もう一度。", ng: true });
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
  function voice() {
    if (!Rec) return;
    try {
      const rec = new Rec();
      rec.lang = "ja-JP"; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = (e) => { const t = e.results[0][0].transcript.replace(/[。、．，.,\s]/g, ""); setAns(t); setMsg({ text: `「${t}」と聞こえた。合っていたら、「答える」を押してね。`, ng: false }); };
      rec.onerror = () => setMsg({ text: "うまく聞き取れなかった。文字で入力してね。", ng: true });
      rec.onend = () => setListening(false);
      setListening(true); setMsg({ text: "聞いています…", ng: false });
      rec.start();
    } catch { setMsg({ text: "この端末では、声での入力が使えない。文字で入力してね。", ng: false }); }
  }
  const imgSrc = r.image ? (/^u\/[a-f0-9]{16}$/.test(r.image) ? API + "/img/" + r.image.slice(2) : r.image) : null;
  void setMsgTop;
  return (
    <div id="riddle">
      <p id="intro" className="mute">{r.intro}</p>
      <p id="q">{r.question}</p>
      {imgSrc && <img id="qimg" src={imgSrc} alt={r.imageAlt || ""} style={{ width: "100%", borderRadius: 10, margin: "8px 0" }} />}
      {action && (
        <div id="act">
          <p id="act-prompt">{action.prompt || (action.type === "shake" ? "スマホを振ろう" : "じっと耳を澄まそう")}</p>
          {coop ? <CoopPanel count={action.count ?? 0} onSolved={onSolved} /> : <ActionPanel key={r.spotName} action={action} onSolved={onSolved} />}
        </div>
      )}
      <p id="role-hint" className="mute">{r.roleHint ? `（${role}だけに見える手がかり）${r.roleHint}` : ""}</p>
      {!(action && !r.textAnswer) && (
        <div id="answer-box">
          <input id="ans" placeholder="答えを入力" autoComplete="off" value={ans} onChange={(e) => setAns(e.target.value)} />
          <button id="submit" onClick={submit}>答える</button>
          {Rec && <button id="voice" className="sub" disabled={listening} onClick={voice}>🎤 声で答える</button>}
        </div>
      )}
      <button id="hintbtn" className="sub" onClick={hint}>ヒントを見る</button>
      <p id="hints" className="mute">{hints.join(" ／ ")}</p>
      <p id="others" className="mute">{others}</p>
      <p id="msg" className={"msg" + (msg.ng ? " ng" : "")}>{msg.text}</p>
    </div>
  );
}

export function App() {
  const [state, setState] = useState<Json | null>(null);
  const [prep, setPrep] = useState(API ? "" : "ただいま準備中です。しばらくしてから開き直してください。");
  const [acked, setAcked] = useState(() => lsGet(ACK_KEY) === "1");
  const [loc, setLoc] = useState<Loc>(null);
  const [radarMsg, setRadarMsg] = useState("");
  const [title, setTitle] = useState("");
  const [final, setFinal] = useState("");
  const [finalMsg, setFinalMsg] = useState({ text: "", ng: false });
  const [surveyed, setSurveyed] = useState(false);
  const busy = useRef(false);
  const lastSent = useRef(0);
  const me = useLiff();
  const memories = useMemories();
  const shop = useShop();

  const playing = Boolean(state && acked && state.role && !state.finished && !state.done);

  const locate = useCallback(async (p: Pos, force = false) => {
    if (busy.current || !state) return;
    const t = Date.now();
    if (!force && t - lastSent.current < 3000) return;
    lastSent.current = t;
    busy.current = true;
    try {
      const r = await api("/locate", "POST", p);
      setLoc(r);
      if (r.status === "at") { setTitle(r.spotName); setRadarMsg("気配がとても濃い。"); }
      else if (r.status === "far") setRadarMsg(r.distance > 400 ? "かすかな気配がする…" : r.distance > 150 ? "気配が強まってきた。" : "すぐ近くにいる。");
      else if (r.status === "low_accuracy") setRadarMsg("位置が定まらない。空の開けた所で、少し待ってみよう。");
    } catch (e) { setRadarMsg((e as Error).message); } finally { busy.current = false; }
  }, [state]);

  const geo = useGeo(playing, (p) => { void locate(p); });

  useEffect(() => {
    if (!API) return;
    api("/state", "GET").then(setState).catch(() => setPrep("つながりません。電波のよい所で、開き直してください。"));
  }, []);

  const solved = (s: Json) => { setState(s); setLoc(null); };
  const testSpot = state?.testSpot as { lat: number; lng: number } | undefined;
  const radarOf = loc?.status === "far" ? { d: loc.distance as number, b: loc.bearing as number } : loc?.status === "at" ? { d: 0, b: 0 } : { d: null, b: 0 };

  return (
    <>
      <h1>仙川 千の釜の謎</h1>
      {me.profile && (
        <div id="me">
          <img id="me-img" alt="" src={me.profile.pictureUrl && /^https:\/\//.test(me.profile.pictureUrl) ? me.profile.pictureUrl : undefined} />
          <span id="me-name">{(me.profile.displayName || "").slice(0, 30)}さん</span>
        </div>
      )}
      {me.needLogin && <button id="login" className="sub" onClick={me.login}>LINEでログイン</button>}
      {me.staff && <a id="staff-link" href="../staff.html" style={{ display: "block", textAlign: "center", background: "#2a3548", color: "var(--fg)", borderRadius: 10, padding: 12, margin: "8px 0", textDecoration: "none" }}>運営メニューを開く</a>}
      <p className="mute" id="intro-top">{state?.texts?.intro ?? "湧き水「千の釜」が弱まり、街の記憶が薄れていく。記憶の聴き手として、気配をたどって歩こう。"}</p>

      {shop && (
        <section id="s-shop" className="card">
          <p className="mute" id="shop-name">{shop.name} の店主より</p>
          <p id="shop-line">{shop.line}</p>
        </section>
      )}

      <Guide />

      {prep && <section id="s-prep" className="card"><p id="prep-msg">{prep}</p></section>}

      {state && !acked && (
        <section id="s-warn" className="card">
          <h2>はじめる前に</h2>
          <p>この旅は、街を歩いて進む。</p>
          <p>歩きながらスマホを見ないこと。謎は、立ち止まって、安全な場所で解こう。</p>
          <p>車や自転車、ほかの人にも気をつけて。</p>
          <button id="warn-ok" onClick={() => { lsSet(ACK_KEY, "1"); setAcked(true); }}>わかった、はじめる</button>
        </section>
      )}

      {state && acked && !state.role && (
        <section id="s-role" className="card">
          <h2>1. 役を選ぶ</h2>
          <div id="roles">
            {(state.roles as string[]).map((r) => (
              <button key={r} onClick={async () => setState(await api("/role", "POST", { role: r }))}>{r}</button>
            ))}
          </div>
        </section>
      )}

      {playing && !geo.permOk && !geo.denied && (
        <section id="s-perm" className="card">
          <h2>気配を感じ取る力を貸して</h2>
          <p>センの気配をたどるには、あなたの今いる場所が必要。</p>
          <p className="mute">位置は、その場で距離を測るだけに使う。保存しない。画面を開いている間だけ使う。</p>
          <button id="perm-ok" onClick={geo.startGps}>位置情報を使う</button>
        </section>
      )}

      {playing && geo.denied && (
        <section id="s-denied" className="card">
          <h2 id="denied-title">{geo.denied.title}</h2>
          <p id="denied-msg">{geo.denied.msg}</p>
          <p className="mute">iPhone: 「設定」→「プライバシーとセキュリティ」→「位置情報サービス」で、LINEとSafariを「このAppの使用中のみ許可」にする。</p>
          <p className="mute">Android: 「設定」→「アプリ」→ LINEまたはChrome →「権限」→「位置情報」を許可する。</p>
          <button id="denied-retry" onClick={geo.retry}>もう一度、試す</button>
        </section>
      )}

      {playing && geo.permOk && (
        <section id="s-play" className="card">
          <p className="mute">役: <span id="role">{state!.role}</span> ／ 小瓶: <span id="bottle" className="bottle">{"●".repeat(state!.index) + "○".repeat(Math.max(0, state!.total - state!.index))}</span></p>
          <h2 id="spot-title">{loc?.status === "at" ? title : `気配をたどる（${Math.min(state!.index + 1, state!.total)}/${state!.total}）`}</h2>
          <Radar distance={radarOf.d} bearing={radarOf.b} />
          <p id="radar-msg" className="msg">{radarMsg}</p>
          {loc?.status === "at" && <Riddle key={loc.spotName} r={loc} role={state!.role} onSolved={solved} setMsgTop={setRadarMsg} />}
        </section>
      )}

      {state && acked && state.role && state.finished && !state.done && (
        <section id="s-end" className="card">
          <h2 id="final-title">{state.texts?.finalTitle ?? "最後の合言葉"}</h2>
          <p id="final-q">{state.texts?.finalQuestion ?? "この街の名前は何から生まれた？"}</p>
          <input id="final" placeholder="合言葉" autoComplete="off" value={final} onChange={(e) => setFinal(e.target.value)} />
          <button id="final-submit" onClick={async () => {
            try {
              const r = await api("/final", "POST", { answer: final });
              if (r.correct) setState(r); else setFinalMsg({ text: "まだ記憶が足りない…", ng: true });
            } catch (e) { setFinalMsg({ text: (e as Error).message, ng: false }); }
          }}>唱える</button>
          <p id="final-msg" className={"msg" + (finalMsg.ng ? " ng" : "")}>{finalMsg.text}</p>
        </section>
      )}

      {state && acked && state.done && (
        <section id="s-done" className="card">
          <h2 id="done-title">{state.texts?.doneTitle ?? "千の釜に水が戻った"}</h2>
          <p id="done-msg">{state.texts?.doneMessage ?? "仙川の記憶が、小瓶いっぱいに溜まった。窓口でこの画面を見せて、証を受け取ろう。"}</p>
          <p className="mute">引換コード</p>
          <p id="reward" className="bottle">{state.rewardCode || ""}</p>
          {me.canShare && <button id="share" className="sub" onClick={() => void me.share([buildShareMessage()])}>LINEの友だちに、さそう</button>}
          {!state.surveyed && !surveyed && <Survey onDone={() => setSurveyed(true)} />}
        </section>
      )}

      {memories.length > 0 && (
        <section id="s-memories" className="card">
          <h2>町の記憶</h2>
          <p className="mute">町の人のつぶやきから生まれた、新しい記憶。LINEで「つぶやく」と送ると、あなたの言葉も、加わるかもしれない。</p>
          <div id="memories">{memories.map((m, i) => <p key={i}>{m.text}</p>)}</div>
        </section>
      )}

      {testSpot && (
        <section id="s-test" className="card">
          <h2>テスト用</h2>
          <p className="mute">現地に行けないときは、次のスポットに着いたことにできる。</p>
          <button id="teleport" className="sub" onClick={() => { geo.useFake(); void locate({ lat: testSpot.lat, lng: testSpot.lng, accuracy: 5 }, true); }}>次のスポットに着いたことにする</button>
          <button id="real" className="sub" onClick={geo.useReal}>実際の位置情報に戻す</button>
        </section>
      )}
    </>
  );
}
