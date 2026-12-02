// 端末の動き。iPhoneは、ユーザー操作の中で許可が要る。非対応の環境では、falseを返すだけで例外は出さない
type DME = typeof DeviceMotionEvent & { requestPermission?: () => Promise<string> };

import { reportError } from "./report";

export async function askMotion(): Promise<boolean> {
  if (typeof DeviceMotionEvent === "undefined") {
    reportError("unsupported", "DeviceMotionEvent 非対応", "motion"); // 非対応の端末の把握(タップで代える)
    return false;
  }
  const D = DeviceMotionEvent as DME;
  if (typeof D.requestPermission === "function") {
    try {
      return (await D.requestPermission()) === "granted";
    } catch {
      return false;
    }
  }
  return true;
}

// 重力を除いた加速度の大きさ(重力を除けない端末は、重力との差で近似する)
export function dynamicAcceleration(e: DeviceMotionEvent): number {
  const acc = e.acceleration && e.acceleration.x != null ? e.acceleration : null;
  const g = e.accelerationIncludingGravity;
  if (acc) return Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
  if (g) return Math.abs(Math.hypot(g.x ?? 0, g.y ?? 0, g.z ?? 0) - 9.81);
  return 0;
}
