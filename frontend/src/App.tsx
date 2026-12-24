import { useCallback, useEffect, useRef, useState } from "react";
import { API, api, lsGet, type Json } from "./api";
import { AppVersionInfo } from "./components/AppVersionInfo";
import { BotLink } from "./components/BotLink";
import { ShareLinks } from "./components/ShareLinks";
import { inviteText } from "./share";
import { Guide } from "./components/Guide";
import { PreMode } from "./components/PreMode";
import { useGeo, useLiff, useMemories, useShop, type Denied, type Pos } from "./hooks";
import { askMotion } from "./motion";
import { unlockAudio } from "./sfx";
import { FeedToast } from "./feed";
import { LineNotify } from "./LineNotify";
import { ACK_KEY, ClosedCard, DeniedCard, distanceOf, DoneCard, EndCard, farMessage, GroupCard, Header, MemoriesCard, PermCard, PlayCard, RoleCard, ShopCard, TestCard, WarnCard } from "./screens";
import { textOf } from "./texts";

// 位置を送り、結果から、画面に出すメッセージを決める
function radarMessage(r: Json): string | null {
  if (r.status === "at") return "気配がとても濃い。";
  if (r.status === "far") return farMessage(distanceOf(r) ?? 500);
  if (r.status === "low_accuracy") return "位置が定まらない。空の開けた所で、少し待ってみよう。";
  return null;
}

function useLocate(state: Json | null) {
  const [loc, setLoc] = useState<Json | null>(null);
  const [radarMsg, setRadarMsg] = useState("");
  const [title, setTitle] = useState("");
  const busy = useRef(false);
  const lastSent = useRef(0);
  const locate = useCallback(async (p: Pos, force = false) => {
    if (busy.current || !state) return;
    const t = Date.now();
    if (!force && t - lastSent.current < 3000) return;
    lastSent.current = t;
    busy.current = true;
    try {
      const r = await api("/locate", "POST", p);
      setLoc(r);
      if (r.status === "at") setTitle(r.spotName);
      const m = radarMessage(r);
      if (m) setRadarMsg(m);
    } catch (e) { setRadarMsg((e as Error).message); } finally { busy.current = false; }
  }, [state]);
  return { loc, setLoc, radarMsg, title, locate };
}

type Screen = "warn" | "group" | "role" | "perm" | "denied" | "closed" | "play" | "end" | "done" | null;

// いま出す画面をひとつ決める。arrived: いまのスポットに着いて、問題を開いているか
function screenOf(state: Json | null, acked: boolean, geo: { permOk: boolean; denied: Denied }, arrived: boolean): Screen {
  if (!state) return null;
  const ev = state.event as { status?: string } | undefined;
  if (ev && ev.status !== "open" && !state.done) return "closed";
  if (!acked) return "warn";
  // おとな・こどもを、先に選ぶ。すでに進めている人(選択の機能より前に始めた人)には、聞かない
  if (!state.role) return state.group ? "role" : "group";
  if (state.done) return "done";
  if (state.finished) return "end";
  // 着いたあとは、位置を取れなくなっても、問題を出し続ける。画面を切り替えると、入力中の文字が消える(#601)
  if (arrived) return "play";
  if (geo.denied) return "denied";
  return geo.permOk ? "play" : "perm";
}

type FinalForm = { value: string; setValue: (v: string) => void; msg: { text: string; ng: boolean }; submit: () => void };

function ScreenView({ screen, state, geo, play, final, canShare, share, onAck, setState }: {
  screen: Screen; state: Json; geo: ReturnType<typeof useGeo>; play: { loc: Json | null; title: string; radarMsg: string; solved: (s: Json) => void };
  final: FinalForm; canShare: boolean; share: (m: unknown[]) => void; onAck: () => void; setState: (s: Json) => void;
}) {
  switch (screen) {
    case "warn": return <WarnCard onOk={onAck} />;
    case "group": return <GroupCard state={state} onPick={setState} />;
    case "role": return <RoleCard state={state} roles={state.roles as string[]} onPick={setState} />;
    case "closed": { const ev = state.event as { status: "before" | "closed"; opensAt: string | null }; return <ClosedCard status={ev.status} opensAt={ev.opensAt} />; }
    case "perm": return <PermCard state={state} />;
    case "denied": return geo.denied ? <DeniedCard denied={geo.denied} onRetry={geo.retry} /> : null;
    case "play": return <PlayCard state={state} loc={play.loc} title={play.title} radarMsg={play.radarMsg} onSolved={play.solved} />;
    case "end": return <EndCard state={state} final={final.value} setFinal={final.setValue} msg={final.msg} onSubmit={final.submit} />;
    case "done": return <DoneCard state={state} canShare={canShare} onShare={share} onRestart={() => { void api("/restart", "POST").then(setState).catch(() => undefined); }} />;
    default: return null;
  }
}

// 運営画面で切り替える、イベントのモード。pre: プレ参加、それ以外: 当日（本編）
const isPre = (state: Json | null) => state?.eventMode === "pre";
// 位置の送信を始めてよいか。本編を遊んでいる最中だけ（プレ参加では、位置を使わない）
const isPlaying = (state: Json | null, acked: boolean) => !isPre(state) && Boolean(state && acked && state.role && !state.finished && !state.done);

function ShareInvite({ state }: { state: Json | null }) {
  return (
    <section className="card" id="share-invite" style={{ textAlign: "center" }}>
      <p className="mute">友だちを誘う</p>
      <div style={{ display: "flex", justifyContent: "center" }}><ShareLinks text={(src) => inviteText(state, src)} idPrefix="invite" /></div>
    </section>
  );
}

export function App() {
  const [state, setState] = useState<Json | null>(null);
  const [prep, setPrep] = useState(API ? "" : "ただいま準備中です。しばらくしてから開き直してください。");
  const [acked, setAcked] = useState(() => lsGet(ACK_KEY) === "1");
  const [final, setFinal] = useState("");
  const [finalMsg, setFinalMsg] = useState({ text: "", ng: false });
  const me = useLiff();
  const memories = useMemories();
  const shop = useShop();
  const { loc, setLoc, radarMsg, title, locate } = useLocate(state);

  const playing = isPlaying(state, acked);
  const geo = useGeo(playing, (p) => { void locate(p); });

  const loadState = useCallback(() => {
    if (!API) return;
    setPrep("");
    api("/state", "GET").then(setState).catch(() => setPrep("つながりません。電波のよい所で、もう一度、試してください。"));
  }, []);
  useEffect(loadState, [loadState]);
  // ブラウザやLINEの上部に出る題も、運営が設定したタイトルに合わせる(#600)
  const pageTitle = textOf(state, "title");
  useEffect(() => { document.title = pageTitle; }, [pageTitle]);
  // 音は、最初に画面へ触れたときに、自動で解錠する(ボタン操作は不要)
  useEffect(() => {
    // 振る出題を、開始ボタンなしで始められるよう、iPhoneのセンサーの許可も、最初の操作の中で求める
    const un = () => { unlockAudio(); void askMotion(); };
    window.addEventListener("pointerdown", un, { once: true });
    window.addEventListener("touchend", un, { once: true });
    return () => { window.removeEventListener("pointerdown", un); window.removeEventListener("touchend", un); };
  }, []);

  const testSpot = state?.testSpot as { lat: number; lng: number } | undefined;

  async function submitFinal() {
    try {
      const r = await api("/final", "POST", { answer: final });
      if (r.correct) setState(r);
      else setFinalMsg({ text: "まだ記憶が足りない…", ng: true });
    } catch (e) { setFinalMsg({ text: (e as Error).message, ng: false }); }
  }

  if (isPre(state)) {
    return (
      <>
        <Header state={state} profile={me.profile} needLogin={me.needLogin} staff={me.staff} login={me.login} intro={textOf(state, "intro")} />
        <PreMode />
        <ShareInvite state={state} />
        <BotLink />
        <AppVersionInfo />
      </>
    );
  }

  return (
    <>
      <Header state={state} profile={me.profile} needLogin={me.needLogin} staff={me.staff} login={me.login} intro={textOf(state, "intro")} />
      {state?.rain === true && <p id="rain-note" className="mute">今日は、雨の日のコースです。屋内を中心に回ります。</p>}
      {shop && <ShopCard shop={shop} />}
      <Guide state={state} />
      {prep && (
        <section id="s-prep" className="card">
          <p id="prep-msg">{prep}</p>
          {API && <button id="prep-retry" onClick={loadState}>もう一度、試す</button>}
        </section>
      )}
      {state && (
        <ScreenView
          screen={screenOf(state, acked, geo, loc?.status === "at")} state={state} geo={geo}
          play={{ loc, title, radarMsg, solved: (s) => { setState(s); setLoc(null); } }}
          final={{ value: final, setValue: setFinal, msg: finalMsg, submit: submitFinal }}
          canShare={me.canShare} share={(m) => void me.share(m)} onAck={() => setAcked(true)} setState={setState}
        />
      )}
      {memories.length > 0 && <MemoriesCard memories={memories} />}
      {testSpot && <TestCard onTeleport={() => { geo.useFake(); void locate({ lat: testSpot.lat, lng: testSpot.lng, accuracy: 5 }, true); }} onReal={geo.useReal} />}
      <ShareInvite state={state} />
        <BotLink />
      <AppVersionInfo />
      <LineNotify started={state !== null} acked={acked} />
      <FeedToast started={state !== null} acked={acked} />
    </>
  );
}
