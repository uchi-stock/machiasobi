import { describe, expect, it, vi } from "vitest";
import { askMotion, dynamicAcceleration } from "./motion";

describe("motion", () => {
  it("センサー非対応の環境でも例外を出さず、falseを返す", async () => {
    vi.stubGlobal("DeviceMotionEvent", undefined);
    expect(await askMotion()).toBe(false);
    vi.unstubAllGlobals();
  });

  it("iPhoneの許可が拒否されても、falseを返す", async () => {
    vi.stubGlobal("DeviceMotionEvent", { requestPermission: () => Promise.resolve("denied") });
    expect(await askMotion()).toBe(false);
    vi.unstubAllGlobals();
  });

  it("重力を除いた加速度が取れない端末は、重力との差で近似する", () => {
    const e = { acceleration: null, accelerationIncludingGravity: { x: 0, y: 0, z: 9.81 } } as unknown as DeviceMotionEvent;
    expect(dynamicAcceleration(e)).toBeCloseTo(0, 5);
  });
});
