import { describe, expect, it } from "vitest";
import { cueFor, tierOf } from "./radarCue";

describe("radarCue", () => {
  it("距離から気配の段階を決める", () => {
    expect([null, 900, 300, 100, 0].map(tierOf)).toEqual([0, 1, 2, 3, 4]);
  });
  it("段階が上がった時だけ鳴らす", () => {
    expect(cueFor(900, 300)).toBe("radar-ping");
    expect(cueFor(300, 100)).toBe("radar-ping");
    expect(cueFor(100, 0)).toBe("reveal");
    expect(cueFor(300, 900)).toBeNull();
    expect(cueFor(300, 250)).toBeNull();
  });
  it("最初の観測では鳴らさない", () => {
    expect(cueFor(null, 100)).toBeNull();
  });
});
