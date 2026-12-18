import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const beep = vi.fn();
vi.mock("../sfx", () => ({ beep: (...args: unknown[]) => beep(...args) }));

import { synthSe } from "./tonePlayer";

// 実音源が無い効果音の合成（仮音）。音の並びと遅延が崩れると
// レーダーの合図や発見時の演出が変わるため、回帰テストで固定する（#462）。
describe("synthSe", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    beep.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("radar-pingは2音を遅延つきで鳴らす", () => {
    synthSe("radar-ping");
    expect(beep).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    expect(beep).toHaveBeenCalledTimes(1);
    expect(beep).toHaveBeenLastCalledWith(880, 0.15, "sine", 0.22);
    vi.advanceTimersByTime(140);
    expect(beep).toHaveBeenCalledTimes(2);
    expect(beep).toHaveBeenLastCalledWith(1320, 0.12, "sine", 0.12);
  });

  it("revealは上昇する4音を鳴らす", () => {
    synthSe("reveal");
    vi.runAllTimers();
    expect(beep.mock.calls.map((call) => call[0])).toEqual([523, 659, 784, 1047]);
  });

  it("未知のIDでは何も鳴らさない", () => {
    synthSe("no-such-se");
    vi.runAllTimers();
    expect(beep).not.toHaveBeenCalled();
  });
});
