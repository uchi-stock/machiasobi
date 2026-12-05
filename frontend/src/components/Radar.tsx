import { useEffect, useRef } from "react";

// 序盤の見た目: 輪・目盛り・北の文字は出さず、気配の方向を指す光の筋と、強さ(長さ・濃さ)だけを見せる
function drawSimple(c: CanvasRenderingContext2D, W: number, distance: number | null, bearing: number) {
  if (distance == null) return;
  const cx = W / 2;
  const strength = Math.max(0, Math.min(1, 1 - distance / 600));
  const len = cx * (0.25 + 0.7 * strength);
  const x = cx + Math.sin(bearing) * len;
  const y = cx - Math.cos(bearing) * len;
  c.strokeStyle = `rgba(79,209,197,${0.25 + 0.75 * strength})`;
  c.lineWidth = 6 + 14 * strength;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(cx, cx);
  c.lineTo(x, y);
  c.stroke();
}

// 気配のレーダー。distance(m)とbearing(rad)が無いときは、輪だけを描く
// 画面上の角度(rad)。端末の向き(度)が取れるときは、向いている方向を上にする
export function screenAngle(bearing: number, heading: number | null): number {
  return heading === null ? bearing : bearing - (heading * Math.PI) / 180;
}

export function Radar({ distance, bearing, simple = false, heading = null }: { distance: number | null; bearing: number; simple?: boolean; heading?: number | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const c = cv?.getContext("2d");
    if (!cv || !c) return;
    const W = cv.width;
    const cx = W / 2;
    c.clearRect(0, 0, W, W);
    if (simple) {
      drawSimple(c, W, distance, screenAngle(bearing, heading));
      return;
    }
    c.strokeStyle = "#2a3548";
    c.lineWidth = 2;
    for (const r of [0.3, 0.6, 0.95]) {
      c.beginPath();
      c.arc(cx, cx, cx * r, 0, 7);
      c.stroke();
    }
    c.fillStyle = "#e8ecf3";
    c.beginPath();
    c.arc(cx, cx, 8, 0, 7);
    c.fill();
    c.fillStyle = "#8b96a8";
    c.font = "28px sans-serif";
    const na = screenAngle(0, heading); // 北の文字は、端末の向きに合わせて回る
    c.fillText("北", cx + Math.sin(na) * (cx - 30) - 14, cx - Math.cos(na) * (cx - 30) + 10);
    if (distance == null) return;
    const strength = Math.max(0, Math.min(1, 1 - distance / 600));
    const rr = cx * 0.95 * (1 - strength * 0.85);
    const a = screenAngle(bearing, heading);
    const x = cx + Math.sin(a) * rr;
    const y = cx - Math.cos(a) * rr;
    const g = c.createRadialGradient(x, y, 0, x, y, 40 + 60 * strength);
    g.addColorStop(0, `rgba(79,209,197,${0.3 + 0.7 * strength})`);
    g.addColorStop(1, "rgba(79,209,197,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, 40 + 60 * strength, 0, 7);
    c.fill();
  }, [distance, bearing, simple, heading]);
  return <canvas id="radar" ref={ref} width={640} height={640} />;
}
