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

  it("止まっているWeb Audioは、再開を試みてから鳴らす。無音のaudioも再生する", async () => {
    const osc = { type: "", frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    const gain = { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
    const resume = vi.fn();
    class Ctx {
      state = "suspended"; currentTime = 0; destination = {};
      resume = resume;
      createBufferSource() { return { buffer: null, connect: vi.fn(), start: vi.fn() }; }
      createBuffer() { return {}; }
      createOscillator() { return osc; }
      createGain() { return gain; }
    }
    const play = vi.fn(() => Promise.resolve());
    class Aud { loop = false; play = play; }
    vi.stubGlobal("AudioContext", Ctx);
    vi.stubGlobal("Audio", Aud);
    vi.resetModules(); // 前のテストで作った、モジュール内のAudioContextを使い回さない
    const fresh = await import("./sfx");
    fresh.unlockAudio();
    resume.mockClear();
    fresh.beep(440, 0.1);
    expect(resume).toHaveBeenCalled();
    expect(osc.start).toHaveBeenCalled();
    expect(play).toHaveBeenCalled();
  });

  it("音は、audio要素でも鳴らす(消音スイッチやWeb Audioの停止の影響を受けない)", async () => {
    const play = vi.fn(() => Promise.resolve());
    const made: { src: string }[] = [];
    class Aud { src = ""; loop = false; volume = 1; currentTime = 0; play = play; constructor() { made.push(this); } }
    vi.stubGlobal("Audio", Aud);
    vi.resetModules();
    const fresh = await import("./sfx");
    fresh.unlockAudio();
    play.mockClear();
    fresh.beep(440, 0.1, "sine", 0.2);
    expect(play).toHaveBeenCalledTimes(1);
    expect(made.some((a) => a.src.startsWith("data:audio/wav;base64,"))).toBe(true);
    fresh.setSoundOn(false);
    fresh.beep(440, 0.1);
    expect(play).toHaveBeenCalledTimes(1);
  });
});

describe("shakeFreq", () => {
  it("1回目は660Hz、5音ごとに1オクターブ上がり、2オクターブで止まる", async () => {
    const { shakeFreq } = await import("./sfx");
    expect(Math.round(shakeFreq(1))).toBe(660);
    expect(Math.round(shakeFreq(6))).toBe(1320);
    expect(Math.round(shakeFreq(11))).toBe(2640);
    expect(Math.round(shakeFreq(100))).toBe(Math.round(660 * 4 * Math.pow(2, 9 / 12)));
  });
});

describe("correctSfx", () => {
  it("音を切っているときは、鳴らさない", async () => {
    const m = await import("./sfx");
    m.setSoundOn(false);
    expect(() => m.correctSfx()).not.toThrow();
    m.setSoundOn(true);
  });
  it("audio要素が無くても、例外を出さない", async () => {
    const m = await import("./sfx");
    expect(() => m.correctSfx()).not.toThrow();
  });
});

describe("correctSfx(専用の要素)", () => {
  it("操作の中で解錠した専用の要素を、音源を替えずに鳴らす", async () => {
    const play = vi.fn(() => Promise.resolve());
    const made: { src: string; volume: number; pause: () => void }[] = [];
    class Aud { src = ""; loop = false; volume = 1; currentTime = 0; preload = ""; play = play; pause = vi.fn(); constructor(src = "") { this.src = src; made.push(this); } }
    vi.stubGlobal("Audio", Aud);
    vi.resetModules();
    const fresh = await import("./sfx");
    fresh.unlockAudio();
    await Promise.resolve(); await Promise.resolve();
    const el = made.find((a) => a.src === fresh.CORRECT_URL);
    expect(el).toBeDefined();
    play.mockClear();
    fresh.correctSfx();
    expect(play).toHaveBeenCalledTimes(1);
    expect(el?.volume).toBe(1);
    expect(el?.src).toBe(fresh.CORRECT_URL);
  });
});
