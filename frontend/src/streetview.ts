// ストリートビューの読み込みと、過去の撮影分の取り出し(#291)
export interface Shot { pano: string; date: Date | null }

// 撮影分の一覧。日付のプロパティ名は固定されていないため、Date型の値を探す。古い順に並べる
export function timelineOf(time: unknown): Shot[] {
  if (!Array.isArray(time)) return [];
  const shots = time.flatMap((t): Shot[] => {
    const rec = t as Record<string, unknown> | null;
    if (!rec || typeof rec.pano !== "string") return [];
    const date = Object.values(rec).find((v): v is Date => v instanceof Date) ?? null;
    return [{ pano: rec.pano, date }];
  });
  return shots.sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));
}

// 鍵のいらない、GoogleマップのストリートビューのURL。画像は、保存も埋め込みもしない(#677)
export function mapsLinkOf(lat: number, lng: number): string {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
}

export function labelOf(s: Shot | undefined): string {
  return s?.date ? `${s.date.getFullYear()}年${s.date.getMonth() + 1}月ごろ` : "";
}

type Win = Window & { google?: { maps?: unknown }; __svReady?: () => void };
let loading: Promise<void> | null = null;

export function loadMaps(key: string): Promise<void> {
  const w = window as Win;
  if (w.google?.maps) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    w.__svReady = () => resolve();
    const el = document.createElement("script");
    el.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=__svReady`;
    el.async = true;
    el.onerror = () => { loading = null; reject(new Error("ストリートビューを読み込めませんでした")); };
    document.head.appendChild(el);
  });
  return loading;
}
