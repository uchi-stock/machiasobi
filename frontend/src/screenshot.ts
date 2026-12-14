// Instagramのスクリーンショットを、送れる大きさに縮める(Issue #363)。サーバーは、250KBまで受け付ける
export const MAX_SIDE = 1000;
export const MAX_BYTES = 240 * 1024;
const QUALITIES = [0.7, 0.55, 0.4, 0.3];

// 長い辺が max を超えるときだけ、縦横比を保って縮める
export function fitSize(w: number, h: number, max = MAX_SIDE): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

// 画像を読み、canvas で縮めて、JPEGにする。端末が対応していなければ、理由を投げる。戻り値の image は、base64(接頭辞なし)
export async function shrinkImage(file: File): Promise<{ image: string; mime: "image/jpeg" }> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") throw new Error("この端末では、画像を縮められません。別のブラウザで、試してください。");
  const bmp = await createImageBitmap(file);
  const { w, h } = fitSize(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("この端末では、画像を縮められません。");
  ctx.drawImage(bmp, 0, 0, w, h);
  for (const q of QUALITIES) {
    const url = canvas.toDataURL("image/jpeg", q);
    const image = url.slice(url.indexOf(",") + 1);
    if ((image.length * 3) / 4 <= MAX_BYTES) return { image, mime: "image/jpeg" };
  }
  throw new Error("画像が大きすぎます。投稿の画面だけが写るように、撮り直してください。");
}
