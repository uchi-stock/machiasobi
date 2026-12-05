import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SceneButton } from "./SceneButton";

vi.mock("../audio/tonePlayer", () => ({ audioManager: { play: vi.fn(), stop: vi.fn() } }));

describe("SceneButton", () => {
  it("押すと再生中の表示になり、もう一度押すと止まる", () => {
    render(<SceneButton />);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button").textContent).toBe("音を止める");
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button").textContent).toContain("聞く");
  });
});
