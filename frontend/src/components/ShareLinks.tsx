// SNSの共有アイコン。タップすると、定型文が入った投稿(共有)画面が開く(#SNS共有リンク)
// Instagramは、文面つきで投稿画面を開く公式の方法が無いため、含めない
import type { ReactNode } from "react";

export type ShareTarget = { id: "x" | "line" | "threads"; label: string; href: (text: string) => string; icon: ReactNode };

const svg = (d: string) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="currentColor" d={d} /></svg>
);

export const TARGETS: ShareTarget[] = [
  { id: "x", label: "Xで投稿する", href: (t) => "https://x.com/intent/post?text=" + encodeURIComponent(t), icon: svg("M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z") },
  { id: "line", label: "LINEで送る", href: (t) => "https://line.me/R/share?text=" + encodeURIComponent(t), icon: svg("M12 2C6.48 2 2 5.58 2 10c0 3.95 3.55 7.27 8.35 7.9.33.07.77.22.88.5.1.25.07.65.03.9l-.14.85c-.04.25-.2.98.86.53 1.06-.45 5.72-3.37 7.8-5.77C21.2 12.9 22 11.5 22 10c0-4.42-4.48-8-10-8z") },
  { id: "threads", label: "Threadsで投稿する", href: (t) => "https://www.threads.net/intent/post?text=" + encodeURIComponent(t), icon: <span aria-hidden="true" style={{ fontWeight: 700, fontSize: 20 }}>@</span> },
];

export function ShareLinks({ text, idPrefix = "share" }: { text: string; idPrefix?: string }) {
  return (
    <div className="share-links" role="group" aria-label="SNSで共有する" style={{ display: "flex", gap: 12, margin: "8px 0" }}>
      {TARGETS.map((t) => (
        <a key={t.id} id={`${idPrefix}-${t.id}`} href={t.href(text)} target="_blank" rel="noopener noreferrer" aria-label={t.label} title={t.label}
          style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: "50%", border: "1px solid currentColor", color: "inherit" }}>
          {t.icon}
        </a>
      ))}
    </div>
  );
}
