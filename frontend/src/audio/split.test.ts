import { describe, expect, it } from "vitest";
import scene from "./yoki-detect.json";
import type { Scene } from "./scene";
import { validateScene } from "./scene";
import { splitScene } from "./split";

describe("splitScene", () => {
  const { auto, voice, bgm } = splitScene(scene as unknown as Scene);
  it("自動の側には、声が入らない", () => {
    expect(auto.steps.some((s) => s.kind === "voice")).toBe(false);
    expect(validateScene(auto)).toEqual([]);
  });
  it("声の側は、声だけを、間をあけて並べる", () => {
    expect(voice.steps.map((s) => s.id)).toEqual(["narration-intro", "character-discovery", "narration-outro"]);
    expect(voice.steps.map((s) => s.at)).toEqual([0, 6000, 12000]);
    expect(validateScene(voice)).toEqual([]);
  });
  it("BGMは、自動の側に入らない(デフォルトでオフ)", () => {
    expect(auto.steps.some((s) => s.kind === "bgm")).toBe(false);
    expect(auto.steps.some((s) => s.kind === "stop" && ["uneasy", "adventure"].includes(String(s.id)))).toBe(false);
    expect(validateScene(auto)).toEqual([]);
  });
  it("BGMの側は、BGMを鳴らす・止める手順だけで、押した瞬間から始まり、止めずに流れ続ける", () => {
    expect(bgm.steps.map((s) => s.kind)).toEqual(["bgm", "stop", "bgm"]);
    expect(bgm.steps[0].at).toBe(0);
    expect(bgm.durationMs).toBeGreaterThan(bgm.steps[bgm.steps.length - 1].at + 60_000);
    expect(validateScene(bgm)).toEqual([]);
  });
});
