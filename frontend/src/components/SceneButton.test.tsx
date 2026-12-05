import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { audioManager } from "../audio/tonePlayer";
import { SceneButton } from "./SceneButton";

vi.mock("../audio/tonePlayer", () => ({ audioManager: { play: vi.fn(), stop: vi.fn() } }));

describe("SceneButton", () => {
  it("画面が出たら、声以外が自動で鳴り、声はボタンで鳴る", () => {
    vi.useFakeTimers();
    const { unmount } = render(<SceneButton />);
    vi.advanceTimersByTime(1);
    const calls = () => vi.mocked(audioManager.play).mock.calls.map((c) => c[0]);
    expect(calls()).toContain("ambient");
    expect(calls()).not.toContain("voice");
    fireEvent.click(screen.getByRole("button"));
    vi.advanceTimersByTime(1);
    expect(calls()).toContain("voice");
    expect(screen.getByRole("button").textContent).toContain("読み上げ中");
    unmount();
    vi.useRealTimers();
  });
});
