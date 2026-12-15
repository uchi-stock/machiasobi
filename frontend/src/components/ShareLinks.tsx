// SNSの共有アイコン(X・Instagram)。各サービスのアイコンを使う(#370)
// X: タップすると、定型文が入った投稿画面が開く
// 画像: 「画像を保存」のリンクと、共有メニュー(Web Share API。使える端末だけ)を添える(#394)
// Instagram: 文面つきで投稿画面を開く公式の方法が無い。文面をコピーしてから、アプリを直接開く(instagram://camera)。
//   アプリが開かなければ(動かない端末・アプリ未導入)、少し待ってから、サイトを開く。このスキームは、公式に文書化されていない
import { useState } from "react";
import { api } from "../api";
import { currentSource } from "../source";
import { SHARE_IMAGE_URL } from "../share";

const X_PATH = "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z";

function XIcon() {
  return <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="currentColor" d={X_PATH} /></svg>;
}

// Instagramのアイコン(角丸の枠・レンズ・ファインダーの点)
function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export const xShareUrl = (text: string) => "https://x.com/intent/post?text=" + encodeURIComponent(text);
export const INSTAGRAM_URL = "https://www.instagram.com/";
export const INSTAGRAM_APP_URL = "instagram://camera";
export const APP_WAIT_MS = 1500;

const circle = { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: "50%", border: "1px solid currentColor", color: "inherit", background: "transparent", padding: 0, cursor: "pointer" } as const;

// 共有アイコンを押した数を数える(個人は特定しない)。失敗しても、共有は止めない
function countClick(sns: "x" | "instagram"): void {
  void api("/share/click", "POST", { sns, src: currentSource() }).catch(() => undefined);
}

// text: 文面。関数のときは、共有先の経路(x-share・ig-share)を受け取って、URLに経路を付けた文面を返す(#413)
export function ShareLinks({ text: textOf, idPrefix = "share" }: { text: string | ((src: string) => string); idPrefix?: string }) {
  const textFor = (src: string) => (typeof textOf === "function" ? textOf(src) : textOf);
  const [msg, setMsg] = useState("");
  // 端末の機能は、あるときだけ使う(iPhoneのSafariなど、無いこともある)
  const canCopy = typeof navigator !== "undefined" && typeof navigator.clipboard?.writeText === "function";
  async function openInstagram() {
    countClick("instagram");
    let copied = false;
    if (canCopy) { try { await navigator.clipboard.writeText(textFor("ig-share")); copied = true; } catch { copied = false; } }
    setMsg(copied ? "文面をコピーしました。Instagramの投稿で、貼り付けてください。" : "Instagramを開きます。投稿の文面は、上の欄から、コピーしてください。");
    // アプリを開く。開けたなら、この画面は裏に回る(hidden)。そのままなら、サイトを開く
    window.location.href = INSTAGRAM_APP_URL;
    window.setTimeout(() => {
      if (typeof document !== "undefined" && !document.hidden) window.open(INSTAGRAM_URL, "_blank", "noopener,noreferrer");
    }, APP_WAIT_MS);
  }
  // 共有メニュー(画像つき)。navigator.share・canShareが無い端末では、ボタンを出さない(#394)
  const canShareSheet = typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function";
  async function shareWithImage() {
    try {
      const blob = await (await fetch(SHARE_IMAGE_URL)).blob();
      const file = new File([blob], "sengawa-share.png", { type: blob.type || "image/png" });
      if (!navigator.canShare({ files: [file] })) { setMsg("この端末では、共有メニューで画像を送れません。「画像を保存」から、保存してください。"); return; }
      await navigator.share({ files: [file], text: textFor("ig-share") });
    } catch (e) {
      // 共有メニューを閉じただけ(AbortError)は、何も言わない
      if (!(e instanceof DOMException && e.name === "AbortError")) setMsg("共有メニューを開けませんでした。「画像を保存」から、保存してください。");
    }
  }
  return (
    <div className="share-links" role="group" aria-label="SNSで共有する" style={{ margin: "8px 0" }}>
      <div style={{ display: "flex", gap: 12 }}>
        <a id={`${idPrefix}-x`} href={xShareUrl(textFor("x-share"))} target="_blank" rel="noopener noreferrer" onClick={() => countClick("x")} aria-label="Xで投稿する" title="Xで投稿する" style={circle}><XIcon /></a>
        <button id={`${idPrefix}-instagram`} type="button" onClick={() => void openInstagram()} aria-label="Instagramで投稿する" title="Instagramで投稿する" style={circle}><InstagramIcon /></button>
      </div>
      <p className="mute" style={{ margin: "6px 0 0", fontSize: "0.9em" }}>
        <a id={`${idPrefix}-image`} href={SHARE_IMAGE_URL} download="sengawa-share.png">画像を保存</a>
        {canShareSheet && <> / <button id={`${idPrefix}-sheet`} type="button" className="sub" onClick={() => void shareWithImage()} style={{ display: "inline", padding: "2px 8px" }}>画像つきで共有</button></>}
      </p>
      {msg && <p role="status" className="mute" id={`${idPrefix}-msg`}>{msg}</p>}
    </div>
  );
}
