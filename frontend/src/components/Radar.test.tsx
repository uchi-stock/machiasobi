import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { Radar } from "./Radar";

function stubCanvas() {
  const ctx = {
    clearRect: vi.fn(), beginPath: vi.fn(), arc: vi.fn(), stroke: vi.fn(), fill: vi.fn(), fillText: vi.fn(),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    strokeStyle: "", lineWidth: 0, fillStyle: "", font: "",
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  return ctx;
}

describe("Radar", () => {
  it("距離が無いときは、輪だけを描く", () => {
    const ctx = stubCanvas();
    render(<Radar distance={null} bearing={0} />);
    expect(ctx.arc).toHaveBeenCalled();
    expect(ctx.createRadialGradient).not.toHaveBeenCalled();
  });

  it("距離があるときは、気配のグラデーションも描く", () => {
    const ctx = stubCanvas();
    render(<Radar distance={100} bearing={1} />);
    expect(ctx.createRadialGradient).toHaveBeenCalled();
  });
});
