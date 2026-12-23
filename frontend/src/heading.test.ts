import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { askHeading, headingOf, smoothAngle, useHeading } from "./heading";

afterEach(() => vi.unstubAllGlobals());

describe("向きの取り出し", () => {
  it("iPhoneは、webkitCompassHeadingを使う", () => {
    expect(headingOf({ webkitCompassHeading: 90 } as never)).toBe(90);
  });
  it("Androidは、絶対値のalphaから、北基準の時計回りに直す", () => {
    expect(headingOf({ absolute: true, alpha: 90 } as never)).toBe(270);
    expect(headingOf({ absolute: true, alpha: 0 } as never)).toBe(0);
  });
  it("コンパス無効の-1は向きにせず、alphaがあればそちらを使う", () => {
    expect(headingOf({ webkitCompassHeading: -1 } as never)).toBeNull();
    expect(headingOf({ webkitCompassHeading: -1, absolute: true, alpha: 90 } as never)).toBe(270);
    expect(headingOf({ webkitCompassHeading: 360 } as never)).toBe(0);
    expect(headingOf({ absolute: true, alpha: 361 } as never)).toBeNull();
  });
  it("相対のalphaや、値が無いときは、null", () => {
    expect(headingOf({ absolute: false, alpha: 10 } as never)).toBeNull();
    expect(headingOf({} as never)).toBeNull();
  });
});

describe("ぶれの抑え", () => {
  it("最初の値は、そのまま。境目をまたいでも、近い向きへ寄る", () => {
    expect(smoothAngle(null, 100)).toBe(100);
    expect(smoothAngle(350, 10, 0.5)).toBeCloseTo(0);
    expect(smoothAngle(10, 350, 0.5)).toBeCloseTo(0);
  });
});

describe("許可", () => {
  it("非対応はfalse。許可の要る端末は、結果に従う。許可の要らない端末は、true", async () => {
    vi.stubGlobal("DeviceOrientationEvent", undefined);
    expect(await askHeading()).toBe(false);
    vi.stubGlobal("DeviceOrientationEvent", { requestPermission: () => Promise.resolve("denied") });
    expect(await askHeading()).toBe(false);
    vi.stubGlobal("DeviceOrientationEvent", { requestPermission: () => Promise.resolve("granted") });
    expect(await askHeading()).toBe(true);
    vi.stubGlobal("DeviceOrientationEvent", { requestPermission: () => Promise.reject(new Error("x")) });
    expect(await askHeading()).toBe(false);
    vi.stubGlobal("DeviceOrientationEvent", class {});
    expect(await askHeading()).toBe(true);
  });
});

describe("useHeading", () => {
  it("触れるまでは、null。許可されて向きが届くと、値になる", async () => {
    vi.stubGlobal("DeviceOrientationEvent", class {});
    const { result } = renderHook(() => useHeading(true));
    expect(result.current).toBeNull();
    await act(async () => { window.dispatchEvent(new Event("click")); await Promise.resolve(); });
    await act(async () => {
      const ev = new Event("deviceorientation") as Event & { webkitCompassHeading: number };
      ev.webkitCompassHeading = 120;
      window.dispatchEvent(ev);
    });
    expect(result.current).toBe(120);
  });
  it("許可されないときは、nullのまま", async () => {
    vi.stubGlobal("DeviceOrientationEvent", { requestPermission: () => Promise.resolve("denied") });
    const { result } = renderHook(() => useHeading(true));
    await act(async () => { window.dispatchEvent(new Event("click")); await Promise.resolve(); });
    await act(async () => {
      const ev = new Event("deviceorientation") as Event & { webkitCompassHeading: number };
      ev.webkitCompassHeading = 120;
      window.dispatchEvent(ev);
    });
    expect(result.current).toBeNull();
  });
});
