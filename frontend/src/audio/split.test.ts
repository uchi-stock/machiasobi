import { describe, expect, it } from "vitest";
import scene from "./yoki-detect.json";
import type { Scene } from "./scene";
import { validateScene } from "./scene";
import { splitScene } from "./split";

describe("splitScene", () => {
  const { auto, voice } = splitScene(scene as unknown as Scene);
  it("自動の側には、声が入らない", () => {
    expect(auto.steps.some((s) => s.kind === "voice")).toBe(false);
    expect(validateScene(auto)).toEqual([]);
  });
  it("声の側は、声だけを、間をあけて並べる", () => {
    expect(voice.steps.map((s) => s.id)).toEqual(["narration-intro", "character-discovery", "narration-outro"]);
    expect(voice.steps.map((s) => s.at)).toEqual([0, 6000, 12000]);
    expect(validateScene(voice)).toEqual([]);
  });
});
