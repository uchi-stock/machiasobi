import { describe, expect, it } from "vitest";
import { distanceOf, farMessage, isRadarSimple } from "./screens";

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

describe("distanceOf（簡易表示では距離が来ない。#379）", () => {
  it("距離が来ていれば、そのまま使う", () => {
    expect(distanceOf({ status: "far", distance: 320, bearing: 1 })).toBe(320);
  });
  it("強さの段階だけなら、文言の分かれ目に合う目安に置き換える", () => {
    expect(farMessage(distanceOf({ status: "far", strength: 1, bearing: 1 })!)).toBe("かすかな気配がする…");
    expect(farMessage(distanceOf({ status: "far", strength: 2, bearing: 1 })!)).toBe("気配が強まってきた。");
    expect(farMessage(distanceOf({ status: "far", strength: 3, bearing: 1 })!)).toBe("すぐ近くにいる。");
  });
  it("farでなければ null", () => {
    expect(distanceOf({ status: "at" })).toBeNull();
    expect(distanceOf(null)).toBeNull();
  });
});
