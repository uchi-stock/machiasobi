// 答え・座標などのコンテンツは、サーバー(API)だけが持つ。この画面は、表示と入力だけを担う
declare global {
  interface Window {
    APP_CONFIG?: { apiUrl?: string };
  }
}

export const API: string = window.APP_CONFIG?.apiUrl ?? "";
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

export async function api(path: string, method: "GET" | "POST", body?: unknown): Promise<Json> {
  let token = lsGet(TOKEN_KEY);
  if (!token) {
    const r = await fetch(API + "/session", { method: "POST" });
    token = ((await r.json()) as { token: string }).token;
    lsSet(TOKEN_KEY, token);
  }
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) throw new Error(data.message || "通信に失敗しました");
  return data;
}
