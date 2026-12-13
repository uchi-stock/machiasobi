import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const play = vi.fn();
const stop = vi.fn();
vi.mock("../audio/tonePlayer", () => ({ audioManager: { play: (...a: unknown[]) => play(...a), stop: (...a: unknown[]) => stop(...a) } }));
import { SceneButton } from "./SceneButton";

const bgmCalls = () => play.mock.calls.filter((c) => c[0] === "bgm");

describe("SceneButton のBGM(デフォルトでオフ)", () => {
  beforeEach(() => { vi.useFakeTimers(); play.mockClear(); stop.mockClear(); });
  afterEach(() => { vi.useRealTimers(); });

  it("開いただけでは、BGMは鳴らない。ボタンの表示は「オフ」", () => {
    const { getByText } = render(<SceneButton />);
    vi.advanceTimersByTime(60_000);
    expect(bgmCalls()).toHaveLength(0);
    expect(getByText(/BGM: オフ/)).toBeTruthy();
  });
  it("オンにすると、すぐBGMが鳴り、もう一度押すと、BGMだけ止まる", () => {
    const { getByText } = render(<SceneButton />);
    fireEvent.click(getByText(/BGM: オフ/));
    vi.advanceTimersByTime(1);
    expect(bgmCalls()).toHaveLength(1);
    expect(getByText(/BGM: オン/)).toBeTruthy();
    stop.mockClear();
    fireEvent.click(getByText(/BGM: オン/));
    expect(stop).toHaveBeenCalled();
    expect(stop.mock.calls.every((c) => ["uneasy", "adventure"].includes(String(c[0])))).toBe(true);
    expect(getByText(/BGM: オフ/)).toBeTruthy();
  });
});
