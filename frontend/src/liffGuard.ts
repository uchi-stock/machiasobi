// LIFFの転送が繰り返されて、画面が再読み込みを繰り返すのを止める歯止め(#295)。
// 短い時間に何度も読み込まれたら、LIFFの初期化をやめる(ログインなしで、遊びは続けられる)
const KEY = "machiasobi-liff-loads";
export const WINDOW_MS = 20000;
export const MAX_LOADS = 4;

export function recentLoads(raw: string | null, now: number): number[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((t): t is number => typeof t === "number" && now - t < WINDOW_MS) : [];
  } catch {
    return [];
  }
}

// この読み込みを数え、続けてよいか(true)を返す。ストレージが使えないときは、続ける
export function allowLiffInit(now = Date.now()): boolean {
  try {
    const loads = [...recentLoads(sessionStorage.getItem(KEY), now), now];
    sessionStorage.setItem(KEY, JSON.stringify(loads));
    return loads.length <= MAX_LOADS;
  } catch {
    return true;
  }
}
