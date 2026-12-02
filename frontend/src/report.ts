import { API } from "./config";

// 現地テストの不具合の把握のため、画面のエラーを、APIへ報告する(#110)。
// 個人情報は、送らない(メッセージ・画面の場所・種類だけ)。報告できなくても、遊びには、影響しない
export type ReportKind = "exception" | "api" | "unsupported";

const MAX_PER_PAGE = 5; // 1回の画面の表示で、送る数の上限
const sent = new Set<string>();

export function reportError(kind: ReportKind, message: string, where = ""): void {
  try {
    if (!API || sent.size >= MAX_PER_PAGE) return;
    const key = kind + ":" + message;
    if (sent.has(key)) return; // 同じ内容は、1回だけ
    sent.add(key);
    void fetch(API + "/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, message: message.slice(0, 200), where: where.slice(0, 60) }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* 報告できなくても、続ける */
  }
}

export function resetReportsForTest(): void {
  sent.clear();
}

// 未処理の例外と、未処理のPromiseの拒否を拾う
export function installGlobalErrorReporting(win: Window = window): void {
  win.addEventListener("error", (e) => reportError("exception", e.message || "error", "window"));
  win.addEventListener("unhandledrejection", (e) => {
    const r = e.reason as { message?: string } | string | undefined;
    reportError("exception", (typeof r === "string" ? r : r?.message) || "unhandledrejection", "promise");
  });
}
