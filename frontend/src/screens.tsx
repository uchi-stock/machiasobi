import { useEffect, useRef, useState } from "react";
import { api, lsSet, type Json } from "./api";
import { audioManager } from "./audio/tonePlayer";
import { cueFor } from "./audio/radarCue";
import { SceneButton } from "./components/SceneButton";
import { Radar } from "./components/Radar";
import { useHeading } from "./heading";
import { Riddle } from "./components/Riddle";
import { Survey } from "./components/Survey";
import type { Denied } from "./hooks";
import { buildShareMessage } from "./share";
import { currentSource } from "./source";
import { linesOf, textOf } from "./texts";

export const ACK_KEY = "machiasobi-ack";
// 文言を読む元の状態。無ければ(読み込み前など)、標準の文言を出す
type WithTexts = { state?: Json | null };

type Profile = { displayName?: string; pictureUrl?: string } | null;

export function Header({ profile, needLogin, staff, login, intro, state = null }: WithTexts & { profile: Profile; needLogin: boolean; staff: boolean; login: () => void; intro: string }) {
  const pic = profile?.pictureUrl?.startsWith("https://") ? profile.pictureUrl : undefined;
  return (
    <>
      <h1>{textOf(state, "title")}</h1>
      {profile && (
        <div id="me">
          <img id="me-img" alt="" src={pic} />
          <span id="me-name">{(profile.displayName || "").slice(0, 30)}さん</span>
        </div>
      )}
      {needLogin && <button id="login" className="sub" onClick={login}>LINEでログイン</button>}
      {staff && <a id="staff-link" href="../staff.html" style={{ display: "block", textAlign: "center", background: "#2a3548", color: "var(--fg)", borderRadius: 10, padding: 12, margin: "8px 0", textDecoration: "none" }}>運営メニューを開く</a>}
      <p className="mute" id="intro-top">{intro}</p>
    </>
  );
}

export function ShopCard({ shop }: { shop: { name: string; line: string } }) {
  return (
    <section id="s-shop" className="card">
      <p className="mute" id="shop-name">{shop.name} の店主より</p>
      <p id="shop-line">{shop.line}</p>
    </section>
  );
}

export function WarnCard({ onOk }: { onOk: () => void }) {
  return (
    <section id="s-warn" className="card">
      <h2>はじめる前に</h2>
      <p>この旅は、街を歩いて進む。</p>
      <p>歩きながらスマホを見ないこと。謎は、立ち止まって、安全な場所で解こう。</p>
      <p>車や自転車、ほかの人にも気をつけて。</p>
      <button id="warn-ok" onClick={() => { lsSet(ACK_KEY, "1"); onOk(); }}>わかった、はじめる</button>
    </section>
  );
}

// 選択をサーバーへ送るカード共通。通信に失敗したら未処理の例外にせず、
// その場で案内して選び直せるようにする。送信中の連打も止める
function usePick(onPick: (state: Json) => void, request: (value: string) => Promise<Json>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const choose = async (value: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      onPick(await request(value));
    } catch {
      setError("通信に失敗しました。電波のよい場所で、もう一度選んでください。");
      setBusy(false);
    }
  };
  return { busy, error, choose };
}

// おとな・こどもの選択。年齢などは聞かない。こどもは、仲間と協力する謎が出る
export function GroupCard({ onPick, state = null }: WithTexts & { onPick: (state: Json) => void }) {
  const { busy, error, choose } = usePick(onPick, (group) => api("/group", "POST", { group }));
  const familyNote = textOf(state, "familyNote"); // 「親子で1台なら、こども」の案内。未設定なら、出さない(#600)
  return (
    <section id="s-group" className="card">
      <h2>{textOf(state, "groupTitle")}</h2>
      <p className="mute">{textOf(state, "groupMessage")}</p>
      {familyNote && <p id="family-note">{familyNote}</p>}
      <div id="groups">
        <button disabled={busy} onClick={() => choose("adult")}>おとな</button>
        <button disabled={busy} onClick={() => choose("child")}>こども</button>
      </div>
      {error && <p className="msg ng" role="alert">{error}</p>}
    </section>
  );
}

export function RoleCard({ roles, onPick, state = null }: WithTexts & { roles: string[]; onPick: (state: Json) => void }) {
  const { busy, error, choose } = usePick(onPick, (role) => api("/role", "POST", { role, src: currentSource() }));
  return (
    <section id="s-role" className="card">
      <h2>{textOf(state, "roleTitle")}</h2>
      <div id="roles">
        {roles.map((r) => (
          <button key={r} disabled={busy} onClick={() => choose(r)}>{r}</button>
        ))}
      </div>
      {error && <p className="msg ng" role="alert">{error}</p>}
    </section>
  );
}

export function PermCard({ state = null }: WithTexts) {
  return (
    <section id="s-perm" className="card">
      <h2>{textOf(state, "permTitle")}</h2>
      <p>{textOf(state, "permMessage")}</p>
      {linesOf(state, "permNote").map((t, i) => <p key={i} className="mute">{t}</p>)}
    </section>
  );
}

// 開催の前と後。始まる日時・終わった旨を出す。引換コードを出した人は、この画面にしない
export function ClosedCard({ status, opensAt }: { status: "before" | "closed"; opensAt: string | null }) {
  const opensDate = opensAt ? new Date(opensAt) : null;
  const when = opensDate && !Number.isNaN(opensDate.getTime()) ? opensDate.toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  const start = when ? `${when} から` : "開催日に";
  const closed = status === "closed";
  return (
    <section id="s-closed" className="card">
      <h2 id="closed-title">{closed ? "今回の開催は、終了しました" : "まだ、始まっていません"}</h2>
      <p id="closed-msg">{closed ? "ご参加ありがとうございました。次の開催を、お楽しみに。" : `${start}、遊べます。もう少しだけ、お待ちください。`}</p>
    </section>
  );
}

export function DeniedCard({ denied, onRetry }: { denied: NonNullable<Denied>; onRetry: () => void }) {
  return (
    <section id="s-denied" className="card">
      <h2 id="denied-title">{denied.title}</h2>
      <p id="denied-msg">{denied.msg}</p>
      <p className="mute">iPhone: 「設定」→「プライバシーとセキュリティ」→「位置情報サービス」で、LINEとSafariを「このAppの使用中のみ許可」にする。</p>
      <p className="mute">Android: 「設定」→「アプリ」→ LINEまたはChrome →「権限」→「位置情報」を許可する。</p>
      <button id="denied-retry" onClick={onRetry}>もう一度、試す</button>
    </section>
  );
}

// 気配の強さに応じた、レーダーの下のメッセージ
export function farMessage(distance: number): string {
  if (distance > 400) return "かすかな気配がする…";
  return distance > 150 ? "気配が強まってきた。" : "すぐ近くにいる。";
}

// 簡易表示では、サーバーは距離を返さず、強さの段階(1〜3)だけを返す(#379)。
// 描画・音・文言は、これまでの距離の目安に置き換えて使う
const STRENGTH_DISTANCE = [0, 500, 275, 100];
export function distanceOf(loc: Json | null): number | null {
  if (loc?.status !== "far") return null;
  if (typeof loc.distance === "number") return loc.distance;
  return STRENGTH_DISTANCE[Number(loc.strength)] ?? null;
}

function radarOf(loc: Json | null): { d: number | null; b: number } {
  if (loc?.status === "far") return { d: distanceOf(loc), b: loc.bearing as number };
  return { d: loc?.status === "at" ? 0 : null, b: 0 };
}

// レーダーを、方向と強さだけの簡易表示にするか。シェアで解放済み(radarFull)なら、いつでも距離つき(#379)。
// 未解放なら、解いた数が、運営の設定(radarSimpleUntil)に届くまで簡易。どちらか早い方で、距離つきになる
export function isRadarSimple(state: Json): boolean {
  return !state.radarFull && Number(state.index) < (Number(state.radarSimpleUntil) || 0);
}

export function PlayCard({ state, loc, title, radarMsg, onSolved }: { state: Json; loc: Json | null; title: string; radarMsg: string; onSolved: (s: Json) => void }) {
  const at = loc?.status === "at";
  const r = radarOf(loc);
  const heading = useHeading(true);
  const prevD = useRef<number | null>(null);
  const d = loc ? r.d : null;
  useEffect(() => {
    const cue = cueFor(prevD.current, d);
    if (cue) audioManager.play("se", cue);
    prevD.current = d;
  }, [d]);
  return (
    <section id="s-play" className="card">
      <p className="mute">役: <span id="role">{state.role}</span> ／ 小瓶: <span id="bottle" className="bottle">{"●".repeat(state.index) + "○".repeat(Math.max(0, state.total - state.index))}</span></p>
      <h2 id="spot-title">{at ? title : `気配をたどる（${Math.min(state.index + 1, state.total)}/${state.total}）`}</h2>
      <Radar distance={r.d} bearing={r.b} heading={heading} simple={isRadarSimple(state)} />
      <p id="radar-msg" className="msg">{radarMsg}</p>
      <SceneButton />
      {at && <Riddle key={loc.spotName} r={loc} role={state.role} onSolved={onSolved} />}
    </section>
  );
}

export function EndCard({ state, final, setFinal, msg, onSubmit }: { state: Json; final: string; setFinal: (v: string) => void; msg: { text: string; ng: boolean }; onSubmit: () => void }) {
  return (
    <section id="s-end" className="card">
      <h2 id="final-title">{textOf(state, "finalTitle")}</h2>
      <p id="final-q">{textOf(state, "finalQuestion")}</p>
      <input id="final" aria-label="最後の合言葉" placeholder="合言葉" autoComplete="off" value={final} onChange={(e) => setFinal(e.target.value)} />
      <button id="final-submit" onClick={onSubmit}>唱える</button>
      <p id="final-msg" className={"msg" + (msg.ng ? " ng" : "")}>{msg.text}</p>
    </section>
  );
}

export function DoneCard({ state, canShare, onShare, onRestart }: { state: Json; canShare: boolean; onShare: (messages: unknown[]) => void; onRestart?: () => void }) {
  return (
    <section id="s-done" className="card">
      <h2 id="done-title">{textOf(state, "doneTitle")}</h2>
      <p id="done-msg">{textOf(state, "doneMessage")}</p>
      <p className="mute">引換コード</p>
      <p id="reward" className="bottle">{state.rewardCode || ""}</p>
      {canShare && <button id="share" className="sub" onClick={() => onShare([buildShareMessage(undefined, state)])}>LINEの友だちに、さそう</button>}
      {!state.surveyed && <Survey />}
      {state.testMode === true && onRestart && (
        <>
          <p className="mute">テスト用: 最初からやり直せる。引換コードは、発行済みのものが残る。</p>
          <button id="restart" className="sub" onClick={onRestart}>最初からやり直す</button>
        </>
      )}
    </section>
  );
}

export function MemoriesCard({ memories }: { memories: { text: string }[] }) {
  return (
    <section id="s-memories" className="card">
      <h2>町の記憶</h2>
      <p className="mute">町の人のつぶやきから生まれた、新しい記憶。LINEで「つぶやく」と送ると、あなたの言葉も、加わるかもしれない。</p>
      <div id="memories">{memories.map((m, i) => <p key={i}>{m.text}</p>)}</div>
    </section>
  );
}

export function TestCard({ onTeleport, onReal }: { onTeleport: () => void; onReal: () => void }) {
  return (
    <section id="s-test" className="card">
      <h2>テスト用</h2>
      <p className="mute">現地に行けないときは、次のスポットに着いたことにできる。</p>
      <button id="teleport" className="sub" onClick={onTeleport}>次のスポットに着いたことにする</button>
      <button id="real" className="sub" onClick={onReal}>実際の位置情報に戻す</button>
    </section>
  );
}
