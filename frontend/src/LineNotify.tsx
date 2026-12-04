import { useEffect, useState } from "react";
import { API, api } from "./api";

// 他の参加者の進行を、LINEの個別メッセージで受け取る設定。
// LINEの中(ミニアプリ)で遊ぶ人は、始めると自動で連携する(「通知をやめる」で止められ、以後は、自動で戻さない)。
// LINEの外では、botに「通知」と送ると出る6桁のコードを入れる
const KEY = "lineNotify"; // "1"=連携している、"0"=本人がやめた、無し=未設定
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const write = (v: "1" | "0") => { try { localStorage.setItem(KEY, v); } catch { /* 画面の表示だけ */ } };

// LINEの中でログイン済みなら、アクセストークンを返す(LIFFが無い・未ログインなら、null)
function lineToken(): string | null {
  try {
    const liff = (window as unknown as { liff?: { isLoggedIn?: () => boolean; getAccessToken?: () => string } }).liff;
    return liff?.isLoggedIn?.() ? liff.getAccessToken?.() ?? null : null;
  } catch { return null; }
}
const REASON: Record<string, string> = {
  invalid: "コードが違うか、期限が切れているよ。botに「通知」と送り直してね。",
  limited: "試す回数が多すぎるよ。あしたまた試してね。",
  unavailable: "いまは、使えないよ。",
};

export function LineNotify({ started, acked }: { started: boolean; acked: boolean }) {
  const [on, setOn] = useState(read() === "1");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const ready = Boolean(API) && started && acked;
  useEffect(() => {
    if (!ready || read() !== null) return; // すでに、連携した・やめた人には、自動で連携しない
    const token = lineToken();
    if (!token) return;
    void (async () => {
      try {
        const r = (await api("/link/auto", "POST", {}, { "X-Line-Access-Token": token })) as { linked?: boolean };
        if (r.linked) { write("1"); setOn(true); }
      } catch { /* 連携できなくても、遊びは続けられる。コードでも連携できる */ }
    })();
  }, [ready]);
  if (!ready) return null;
  const link = async () => {
    try {
      const r = (await api("/link", "POST", { code })) as { linked?: boolean; reason?: string };
      if (r.linked) { write("1"); setOn(true); setCode(""); setMsg(""); } else setMsg(REASON[r.reason ?? ""] ?? REASON.invalid);
    } catch { setMsg("つながらなかったよ。もう一度ね。"); }
  };
  const unlink = async () => {
    try { await api("/unlink", "POST", {}); write("0"); setOn(false); setMsg(""); } catch { setMsg("つながらなかったよ。もう一度ね。"); }
  };
  return (
    <details id="line-notify" className="card">
      <summary>{on ? "LINEで知らせる(つながっているよ)" : "LINEで知らせる"}</summary>
      {on ? (
        <>
          <p>他の人の進み具合を、LINEで知らせるよ(だれかは、わからないよ)。いらないときは、止めてね。</p>
          <button id="line-unlink" className="sub" onClick={() => void unlink()}>通知をやめる</button>
        </>
      ) : (
        <>
          <p>LINEのbotに「通知」と送ると、6桁の数字が届くよ。その数字を入れてね。他の人の進み具合が、LINEに届くよ(だれかは、わからないよ)。</p>
          <input id="line-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
          <button id="line-link" onClick={() => void link()} disabled={code.length < 6}>つなぐ</button>
        </>
      )}
      {msg && <p id="line-msg" role="status">{msg}</p>}
    </details>
  );
}
