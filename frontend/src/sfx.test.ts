import { afterEach, describe, expect, it, vi } from "vitest";
import { beep, doneSfx, isSoundOn, roundSfx, setSoundOn, shakeSfx, unlockAudio, vibrate } from "./sfx";

describe("sfx", () => {
  afterEach(() => { vi.unstubAllGlobals(); setSoundOn(true); });

  it("音が使えない環境でも、例外を出さない", () => {
    expect(() => { unlockAudio(); beep(440, 0.1); shakeSfx(1); roundSfx(); doneSfx(); }).not.toThrow();
  });

  it("音のオン・オフを切り替えられる", () => {
    setSoundOn(false);
    expect(isSoundOn()).toBe(false);
    setSoundOn(true);
    expect(isSoundOn()).toBe(true);
  });

  it("振動は、対応する端末だけで呼ぶ", () => {
    const v = vi.fn();
    vi.stubGlobal("navigator", { vibrate: v });
    vibrate(30);
    expect(v).toHaveBeenCalledWith(30);
    vi.stubGlobal("navigator", {});
    expect(() => vibrate(30)).not.toThrow();
  });

  it("Web Audioが使えるなら、解錠して音を鳴らす", () => {
    const osc = { type: "", frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    const gain = { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
    class Ctx {
      state = "running"; currentTime = 0; destination = {};
      resume = vi.fn();
      createBufferSource() { return { buffer: null, connect: vi.fn(), start: vi.fn() }; }
      createBuffer() { return {}; }
      createOscillator() { return osc; }
      createGain() { return gain; }
    }
    vi.stubGlobal("AudioContext", Ctx);
    unlockAudio();
    beep(660, 0.1, "sine", 0.2);
    expect(osc.start).toHaveBeenCalled();
    expect(osc.frequency.value).toBe(660);
  });
});
