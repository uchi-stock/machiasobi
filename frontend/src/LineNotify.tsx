import { useState } from "react";
import { API, api } from "./api";

// 他の参加者の進行を、LINEの個別メッセージで受け取る設定。botに「通知」と送ると出る6桁のコードを入れる(任意)
const KEY = "lineNotify";
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
const write = (on: boolean) => { try { if (on) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* 画面の表示だけ */ } };
const REASON: Record<string, string> = {
  invalid: "コードが違うか、期限が切れているよ。botに「通知」と送り直してね。",
  limited: "試す回数が多すぎるよ。あしたまた試してね。",
  unavailable: "いまは、使えないよ。",
};

export function LineNotify({ started, acked }: { started: boolean; acked: boolean }) {
  const [on, setOn] = useState(read);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  if (!API || !started || !acked) return null;
  const link = async () => {
    try {
      const r = (await api("/link", "POST", { code })) as { linked?: boolean; reason?: string };
      if (r.linked) { write(true); setOn(true); setCode(""); setMsg(""); } else setMsg(REASON[r.reason ?? ""] ?? REASON.invalid);
    } catch { setMsg("つながらなかったよ。もう一度ね。"); }
  };
  const unlink = async () => {
    try { await api("/unlink", "POST", {}); write(false); setOn(false); setMsg(""); } catch { setMsg("つながらなかったよ。もう一度ね。"); }
  };
  return (
    <details id="line-notify" className="card">
      <summary>{on ? "LINEで知らせる(つながっているよ)" : "LINEで知らせる"}</summary>
      {on ? (
        <button id="line-unlink" className="sub" onClick={() => void unlink()}>通知をやめる</button>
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
