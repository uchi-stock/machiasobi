// プレ参加モード(#358)。当日の前に、お題の投稿をSNSでシェアして、投稿のURLを出すと、レーダーが解放される。
// 投稿は、直接は検知できない。出されたURLを、サーバーが公式の方法で確かめる
import { useCallback, useEffect, useState } from "react";
import { api, type Json } from "../api";
import { withOfficialHashtag } from "../share";
import { withSrc } from "../source";
import { shrinkImage } from "../screenshot";
import { ShareLinks } from "./ShareLinks";

export type Campaign = {
  id: string; name: string; prompt: string; targetSns: string; requiredText: string; requiredHashtags: string[];
  requiredUrl: string; points?: number; maxPerUser: number;
};

// シェアする文面。文言・ハッシュタグ・URLを、並べる
// src: 共有先の経路。あれば、URLに経路を付ける(#413)。投稿の検証は、URLの経路を見ない
export function shareTextOf(c: Campaign, src?: string): string {
  const url = c.requiredUrl && src ? withSrc(c.requiredUrl, src) : c.requiredUrl;
  return [c.requiredText, ...withOfficialHashtag(c.requiredHashtags), url].filter(Boolean).join(" ");
}

// Xの投稿画面を開くURL(文面を入れた状態)。本文の中のURLも、そのまま入る
export function xIntentUrl(c: Campaign): string {
  return "https://x.com/intent/post?text=" + encodeURIComponent(shareTextOf(c));
}

function CampaignCard({ c, onDone }: { c: Campaign; onDone: () => void }) {
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState({ text: "", ng: false });
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const text = shareTextOf(c, "ig-share"); // 欄とコピーの文面。主に、アイコンで開けないSNS(Instagramなど)で使う
  // 端末の機能は、あるときだけ使う(iPhoneのSafariなど、無いこともある)
  const canCopy = typeof navigator !== "undefined" && typeof navigator.clipboard?.writeText === "function";

  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  }
  async function submit() {
    if (!url.trim() || busy) return;
    setBusy(true);
    try {
      const r = await api("/share/submit", "POST", { campaignId: c.id, postUrl: url.trim() });
      setMsg({ text: r.message || "", ng: r.status !== "SUCCESS" });
      if (r.status === "SUCCESS") { setUrl(""); onDone(); }
    } catch (e) { setMsg({ text: (e as Error).message, ng: true }); }
    setBusy(false);
  }

  // Instagram: スクリーンショットを縮めて出す。確信できないものは、運営の確認になる(MANUAL_REVIEW)
  async function submitShot(file: File | undefined) {
    if (!file || busy) return;
    setBusy(true);
    try {
      const img = await shrinkImage(file);
      const r = await api("/share/screenshot", "POST", { campaignId: c.id, ...img });
      setMsg({ text: r.message || "", ng: r.status === "REJECTED" });
      if (r.status === "SUCCESS") onDone();
    } catch (e) { setMsg({ text: (e as Error).message, ng: true }); }
    setBusy(false);
  }

  return (
    <section className="card" id={`share-${c.id}`}>
      <h2>{c.name}</h2>
      {c.prompt && <p id={`prompt-${c.id}`}>お題: {c.prompt}</p>}
      <p className="mute">投稿して、そのURLを出すと、当日のレーダーで、方向だけでなく距離もわかるようになります。Xは投稿のURL、Instagramはスクリーンショットで確認します。</p>
      <label htmlFor={`text-${c.id}`} className="mute">投稿の文面（このまま使ってください）</label>
      <textarea id={`text-${c.id}`} readOnly value={text} rows={3} style={{ width: "100%", boxSizing: "border-box" }} />
      <p className="mute">アイコンをタップすると、この文面が入った投稿画面が開きます。</p>
      <ShareLinks text={(src) => shareTextOf(c, src)} idPrefix={`s-${c.id}`} />
      {canCopy && <button type="button" className="sub" onClick={() => void copy()}>{copied ? "コピーしました" : "文面をコピーする"}</button>}
      <label htmlFor={`url-${c.id}`} className="mute" style={{ display: "block", marginTop: 12 }}>投稿したら、その投稿のURLを貼ってください</label>
      <input id={`url-${c.id}`} type="text" inputMode="url" placeholder="https://x.com/…/status/…" value={url} onChange={(e) => setUrl(e.target.value)} />
      <button type="button" disabled={busy || !url.trim()} onClick={() => void submit()}>{busy ? "確認しています…" : "URLを出す"}</button>
      <p className="mute" style={{ marginTop: 16 }}>Instagramに投稿したときは、投稿の画面のスクリーンショットを出してください（ハッシュタグが写るように）。確認のあと、レーダーが使えるようになります。</p>
      <label htmlFor={`shot-${c.id}`} className="mute">スクリーンショットを選ぶ</label>
      <input id={`shot-${c.id}`} type="file" accept="image/*" disabled={busy} onChange={(e) => { void submitShot(e.target.files?.[0]); e.target.value = ""; }} />
      {msg.text && <p role="status" className={msg.ng ? "ng" : "ok"}>{msg.text}</p>}
    </section>
  );
}

export function PreMode() {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [radar, setRadar] = useState(false);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api("/share/campaigns", "GET")
      .then((r: Json) => { setCampaigns(r.campaigns || []); setRadar(Boolean(r.radar)); })
      .catch((e: Error) => setErr(e.message));
  }, []);
  useEffect(load, [load]);

  return (
    <div id="premode">
      <section className="card">
        <h2>プレ参加</h2>
        <p>当日の前に、お題の投稿をシェアすると、当日のレーダーが、距離つきで使えるようになります。</p>
        <p id="radar-status">当日のレーダー: <strong>{radar ? "距離つき（解放ずみ）" : "方向だけ（シェアで解放）"}</strong></p>
      </section>
      {err && <p className="ng" role="alert">{err}</p>}
      {campaigns && campaigns.length === 0 && <p className="mute" id="no-campaign">いま受け付けているお題は、ありません。</p>}
      {(campaigns || []).map((c) => <CampaignCard key={c.id} c={c} onDone={() => setRadar(true)} />)}
    </div>
  );
}
