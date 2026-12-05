import { describe, expect, it } from "vitest";
import yoki from "./yoki-detect.json";
import { playScene, validateScene, type Player, type Scene } from "./scene";

const scene = yoki as Scene;

function fakeTimers() {
  const q: { at: number; fn: () => void; dead?: boolean }[] = [];
  return {
    set: (fn: () => void, at: number) => { const h = { at, fn }; q.push(h); return h; },
    clear: (h: unknown) => { (h as { dead?: boolean }).dead = true; },
    run: () => q.filter((h) => !h.dead).sort((a, b) => a.at - b.at).forEach((h) => h.fn()),
  };
}
function recorder() {
  const log: string[] = [];
  const player: Player = { play: (k, id) => log.push(`play:${k}:${id}`), stop: (id) => log.push(`stop:${id ?? "*"}`) };
  return { log, player };
}

describe("シーン定義", () => {
  it("同梱の定義は、正しい", () => {
    expect(validateScene(scene)).toEqual([]);
  });
  it("誤りを見つける", () => {
    expect(validateScene({ scene: "", durationMs: 0, steps: [] })).toHaveLength(2);
    const bad = { scene: "a", durationMs: 100, steps: [{ at: 50, kind: "se", id: "x" }, { at: 10, kind: "se", id: "y" }, { at: 500, kind: "zzz", id: "z" }] } as unknown as Scene;
    expect(validateScene(bad)).toHaveLength(3);
  });
});

describe("playScene", () => {
  it("時刻の順に鳴らし、最後に止める", () => {
    const t = fakeTimers();
    const r = recorder();
    playScene(scene, r.player, t);
    t.run();
    expect(r.log[0]).toBe("play:ambient:wind");
    expect(r.log).toContain("stop:uneasy");
    expect(r.log.filter((l) => l === "play:se:radar-ping")).toHaveLength(3);
    expect(r.log[r.log.length - 1]).toBe("stop:*");
  });
  it("取り消すと、予約を消して止める", () => {
    const t = fakeTimers();
    const r = recorder();
    const cancel = playScene(scene, r.player, t);
    cancel();
    t.run();
    expect(r.log).toEqual(["stop:*"]);
  });
  it("定義が不正なら、鳴らさない。playerが例外を出しても、続ける", () => {
    const t = fakeTimers();
    const r = recorder();
    playScene({ scene: "", durationMs: 0, steps: [] }, r.player, t);
    t.run();
    expect(r.log).toEqual([]);
    const boom: Player = { play: () => { throw new Error("x"); }, stop: () => undefined };
    const t2 = fakeTimers();
    playScene(scene, boom, t2);
    expect(() => t2.run()).not.toThrow();
  });
});
