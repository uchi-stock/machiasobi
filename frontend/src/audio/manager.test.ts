import { describe, expect, it, vi } from "vitest";
import { createAudioManager, type El, type Manifest } from "./manager";

const manifest: Manifest = {
  ping: { kind: "se" },
  wind: { kind: "ambient", file: "/w.mp3", volume: 0.5 },
  tune: { kind: "bgm", file: "/t.mp3" },
  hello: { kind: "voice", file: "/h.mp3" },
};

function setup() {
  const els: (El & { paused: boolean })[] = [];
  const synth = vi.fn();
  const createEl = () => {
    const el = { src: "", volume: 1, loop: false, onended: null, paused: false, play: () => Promise.resolve(), pause() { el.paused = true; } } as El & { paused: boolean };
    els.push(el);
    return el;
  };
  return { els, synth, m: createAudioManager({ manifest, createEl, synth }) };
}

describe("AudioManager", () => {
  it("fileの無い効果音は、合成音で鳴らす。未知のIDや種類違いは、鳴らさない", () => {
    const { m, synth, els } = setup();
    m.play("se", "ping");
    m.play("se", "nope");
    m.play("bgm", "ping");
    expect(synth).toHaveBeenCalledTimes(1);
    expect(els).toHaveLength(0);
  });
  it("BGM・環境音は、ループして鳴る。音量は、素材の値", () => {
    const { m, els } = setup();
    m.play("ambient", "wind");
    m.play("bgm", "tune");
    expect(els[0].loop).toBe(true);
    expect(els[0].volume).toBe(0.5);
    expect(els[1].volume).toBe(1);
  });
  it("ボイスの間は、BGMの音量を下げ、終わると戻す", () => {
    const { m, els } = setup();
    m.play("bgm", "tune");
    m.play("voice", "hello");
    expect(els[0].volume).toBeCloseTo(0.3);
    els[1].onended?.();
    expect(els[0].volume).toBe(1);
  });
  it("ミュート・全体の音量・停止", () => {
    const { m, els } = setup();
    m.play("bgm", "tune");
    m.setMuted(true);
    expect(els[0].volume).toBe(0);
    m.setMuted(false);
    m.setVolume(0.5);
    expect(els[0].volume).toBe(0.5);
    m.stop("tune");
    expect(els[0].paused).toBe(true);
    m.play("bgm", "tune");
    m.stop();
    expect(els[1].paused).toBe(true);
  });
  it("playが失敗しても、例外を出さない", () => {
    const m = createAudioManager({ manifest, createEl: () => { throw new Error("x"); }, synth: () => undefined });
    expect(() => m.play("bgm", "tune")).not.toThrow();
  });
});
