import { useEffect, useRef } from "react";

// 気配のレーダー。distance(m)とbearing(rad)が無いときは、輪だけを描く
export function Radar({ distance, bearing }: { distance: number | null; bearing: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const c = cv?.getContext("2d");
    if (!cv || !c) return;
    const W = cv.width;
    const cx = W / 2;
    c.clearRect(0, 0, W, W);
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
    c.fillText("北", cx - 14, 34);
    if (distance == null) return;
    const strength = Math.max(0, Math.min(1, 1 - distance / 600));
    const rr = cx * 0.95 * (1 - strength * 0.85);
    const x = cx + Math.sin(bearing) * rr;
    const y = cx - Math.cos(bearing) * rr;
    const g = c.createRadialGradient(x, y, 0, x, y, 40 + 60 * strength);
    g.addColorStop(0, `rgba(79,209,197,${0.3 + 0.7 * strength})`);
    g.addColorStop(1, "rgba(79,209,197,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, 40 + 60 * strength, 0, 7);
    c.fill();
  }, [distance, bearing]);
  return <canvas id="radar" ref={ref} width={640} height={640} />;
}
