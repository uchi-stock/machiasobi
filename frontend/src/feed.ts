import { createElement, useEffect, useState } from "react";
import { API, api } from "./api";

// 他の参加者の進行(匿名)の知らせ。20秒おきに確かめる(画面が見えている間だけ)。
// 最後まで終わった人・始めてから6時間以上の人には、サーバーが送らない
const POLL_MS = 20000;
const SHOW_MS = 5000;
const TEXT: Record<string, string> = {
  started: "だれかが、旅を始めた",
  solved: "だれかが、謎を解いた",
  done: "だれかが、最後までたどりついた",
};

export function useFeed(enabled: boolean): string {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!enabled || !API) return;
    let since: number | undefined;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const r = (await api("/feed", "POST", { since })) as { events?: { kind: string }[]; now?: number };
        if (typeof r.now === "number") since = r.now;
        const last = (r.events ?? []).filter((e) => TEXT[e.kind]).pop();
        if (last) {
          setText(TEXT[last.kind]);
          clearTimeout(hideTimer);
          hideTimer = setTimeout(() => setText(""), SHOW_MS);
        }
      } catch {
        /* 知らせが出ないだけ */
      }
    };
    void tick();
    const id = setInterval(() => void tick(), POLL_MS);
    return () => { clearInterval(id); clearTimeout(hideTimer); };
  }, [enabled]);
  return text;
}

// 画面の上に、知らせを数秒だけ出す
export function FeedToast({ started, acked }: { started: boolean; acked: boolean }) {
  const text = useFeed(started && acked);
  return text ? createElement("p", { id: "feed-toast", role: "status", "aria-live": "polite" }, text) : null;
}
