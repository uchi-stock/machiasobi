// 端末の向き(コンパス)。取れない・許可されないときは、nullのまま(レーダーは、北を上にした表示に戻る)
import { useEffect, useState } from "react";

type DOE = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
type OrientationEvent = DeviceOrientationEvent & { webkitCompassHeading?: number };

// イベントから、北を0度とした時計回りの角度(0〜360)を取り出す。取れなければ、null
export function headingOf(e: OrientationEvent): number | null {
  // iPhoneはコンパスが使えないときwebkitCompassHeadingに-1を入れるため、
  // 0〜360の範囲外は向きとして扱わず、alphaへフォールバックする（#462）
  const compass = e.webkitCompassHeading;
  if (typeof compass === "number" && Number.isFinite(compass) && compass >= 0 && compass <= 360) return compass % 360;
  if (e.absolute && typeof e.alpha === "number" && Number.isFinite(e.alpha) && e.alpha >= 0 && e.alpha <= 360) return (360 - e.alpha) % 360;
  return null;
}

// 角度のぶれを抑える(0度と360度の境目をまたいでも、近い向きへ寄せる)
export function smoothAngle(prev: number | null, next: number, k = 0.25): number {
  if (prev === null) return next;
  const d = ((next - prev + 540) % 360) - 180;
  return (prev + d * k + 360) % 360;
}

// 端末の向きを使う許可。iPhoneは、ユーザー操作の中で求める。非対応の環境では、falseを返すだけ
export async function askHeading(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === "undefined") return false;
  const D = DeviceOrientationEvent as DOE;
  if (typeof D.requestPermission === "function") {
    try {
      return (await D.requestPermission()) === "granted";
    } catch {
      return false;
    }
  }
  return true;
}

// 最初に画面へ触れたときに許可を求め、向きを返す。値は、約2度以上変わったときだけ更新する
export function useHeading(enabled: boolean): number | null {
  const [heading, setHeading] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    let smooth: number | null = null;
    let shown: number | null = null;
    const onOrient = (ev: Event) => {
      const h = headingOf(ev as OrientationEvent);
      if (h === null) return;
      smooth = smoothAngle(smooth, h);
      if (shown === null || Math.abs(((smooth - shown + 540) % 360) - 180) >= 2) {
        shown = smooth;
        setHeading(smooth);
      }
    };
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      void askHeading().then((ok) => {
        if (!ok) return;
        window.addEventListener("deviceorientationabsolute", onOrient);
        window.addEventListener("deviceorientation", onOrient);
      });
    };
    window.addEventListener("touchend", start, { once: true });
    window.addEventListener("click", start, { once: true });
    return () => {
      window.removeEventListener("touchend", start);
      window.removeEventListener("click", start);
      window.removeEventListener("deviceorientationabsolute", onOrient);
      window.removeEventListener("deviceorientation", onOrient);
    };
  }, [enabled]);
  return heading;
}
