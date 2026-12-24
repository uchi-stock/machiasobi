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
const magnitude = (v: { x: number | null; y: number | null; z: number | null } | null): number | null => {
  if (!v) return null;
  const axes = [v.x, v.y, v.z];
  // 1軸でも欠けている・有限でない値は、大きさを誤るため使わない
  return axes.every((a) => typeof a === "number" && Number.isFinite(a)) ? Math.hypot(...(axes as number[])) : null;
};

export function dynamicAcceleration(e: DeviceMotionEvent): number {
  const acc = magnitude(e.acceleration);
  if (acc !== null) return acc;
  const g = magnitude(e.accelerationIncludingGravity);
  return g === null ? 0 : Math.abs(g - 9.81);
}
