// 答え・座標などのコンテンツは、サーバー(API)だけが持つ。この画面は、表示と入力だけを担う
import { API } from "./config";
import { reportError } from "./report";

export { API };
const TOKEN_KEY = "machiasobi-token";

export function lsGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
export function lsSet(k: string, v: string): void {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* 保存できなくても動く */
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any, sonarjs/redundant-type-aliases -- 通信の本文は形が決まらないため、any
export type Json = any;

export async function api(path: string, method: "GET" | "POST", body?: unknown, extraHeaders?: Record<string, string>): Promise<Json> {
  let token = lsGet(TOKEN_KEY);
  if (!token) {
    const r = await fetch(API + "/session", { method: "POST" });
    token = ((await r.json()) as { token: string }).token;
    lsSet(TOKEN_KEY, token);
  }
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) {
    if (res.status >= 500) reportError("api", `${method} ${path} ${res.status}`, "api"); // サーバーの不具合だけ報告する(誤答などの、普通の失敗は、報告しない)
    throw new Error(data.message || "通信に失敗しました");
  }
  return data;
}
