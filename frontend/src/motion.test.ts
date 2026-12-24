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

describe("motion（続き）", () => {
  it("iPhoneで、許可されたときは、trueを返す。許可のダイアログが失敗したときは、falseを返す", async () => {
    vi.stubGlobal("DeviceMotionEvent", { requestPermission: () => Promise.resolve("granted") });
    expect(await askMotion()).toBe(true);
    vi.stubGlobal("DeviceMotionEvent", { requestPermission: () => Promise.reject(new Error("x")) });
    expect(await askMotion()).toBe(false);
    vi.unstubAllGlobals();
  });

  it("許可の仕組みが無い端末(Android等)は、そのまま使える", async () => {
    vi.stubGlobal("DeviceMotionEvent", class {});
    expect(await askMotion()).toBe(true);
    vi.unstubAllGlobals();
  });

  it("重力を除いた加速度が取れるときは、その大きさを使う。どちらも無いときは0", () => {
    const withAcc = { acceleration: { x: 3, y: 4, z: 0 }, accelerationIncludingGravity: null } as unknown as DeviceMotionEvent;
    expect(dynamicAcceleration(withAcc)).toBe(5);
    const none = { acceleration: null, accelerationIncludingGravity: null } as unknown as DeviceMotionEvent;
    expect(dynamicAcceleration(none)).toBe(0);
  });

  it("加速度の1軸が欠けている・NaNのときは、重力込みの値へフォールバックする", () => {
    const partial = { acceleration: { x: 3, y: null, z: 0 }, accelerationIncludingGravity: { x: 0, y: 0, z: 19.62 } } as unknown as DeviceMotionEvent;
    expect(dynamicAcceleration(partial)).toBeCloseTo(9.81, 5);
    const nan = { acceleration: { x: Number.NaN, y: 0, z: 0 }, accelerationIncludingGravity: null } as unknown as DeviceMotionEvent;
    expect(dynamicAcceleration(nan)).toBe(0);
    const infGravity = { acceleration: null, accelerationIncludingGravity: { x: Number.POSITIVE_INFINITY, y: 0, z: 0 } } as unknown as DeviceMotionEvent;
    expect(dynamicAcceleration(infGravity)).toBe(0);
  });
});
