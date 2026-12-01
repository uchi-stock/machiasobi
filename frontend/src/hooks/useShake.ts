import { useEffect, useState } from "react";

// 端末を振ったことを検知する。iOS Safariなど非対応の環境でも、例外を出さない
export function isShakeSupported(): boolean {
  return typeof window !== "undefined" && typeof window.DeviceMotionEvent !== "undefined";
}

export function useShake(onShake: () => void, threshold = 18): { supported: boolean } {
  const [supported] = useState(isShakeSupported);
  useEffect(() => {
    if (!supported) return;
    const handler = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a) return;
      const mag = Math.sqrt((a.x ?? 0) ** 2 + (a.y ?? 0) ** 2 + (a.z ?? 0) ** 2);
      if (mag > threshold) onShake();
    };
    window.addEventListener("devicemotion", handler);
    return () => window.removeEventListener("devicemotion", handler);
  }, [supported, threshold, onShake]);
  return { supported };
}
