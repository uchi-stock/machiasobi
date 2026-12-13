import { describe, expect, it } from "vitest";
import { isRadarSimple } from "./screens";

describe("isRadarSimple（シェアの解放と、解いた数の併用）", () => {
  it("未解放で、解いた数が設定に届かないあいだは、簡易（方向と強さだけ）", () => {
    expect(isRadarSimple({ index: 0, radarSimpleUntil: 3, radarFull: false })).toBe(true);
    expect(isRadarSimple({ index: 2, radarSimpleUntil: 3 })).toBe(true);
  });
  it("解いた数が設定に届いたら、距離つき（解いた数による解放）", () => {
    expect(isRadarSimple({ index: 3, radarSimpleUntil: 3, radarFull: false })).toBe(false);
  });
  it("シェアで解放済みなら、解いた数に関わらず、最初から距離つき（より早く解放される）", () => {
    expect(isRadarSimple({ index: 0, radarSimpleUntil: 5, radarFull: true })).toBe(false);
  });
  it("設定が0（既定）なら、これまでどおり、最初から距離つき", () => {
    expect(isRadarSimple({ index: 0, radarSimpleUntil: 0, radarFull: false })).toBe(false);
  });
});
