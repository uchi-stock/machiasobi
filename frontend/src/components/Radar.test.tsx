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

describe("Radar(序盤の見た目)", () => {
  it("方向と強さだけを描く。輪・北の文字は出さない", () => {
    const ctx = { ...stubCanvas(), moveTo: vi.fn(), lineTo: vi.fn(), lineCap: "" };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    render(<Radar distance={100} bearing={1} simple />);
    expect(ctx.lineTo).toHaveBeenCalled();
    expect(ctx.arc).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
  });
  it("距離が無いときは、何も描かない", () => {
    const ctx = { ...stubCanvas(), moveTo: vi.fn(), lineTo: vi.fn(), lineCap: "" };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    render(<Radar distance={null} bearing={0} simple />);
    expect(ctx.lineTo).not.toHaveBeenCalled();
  });
});

describe("screenAngle", () => {
  it("向きが無ければ北が上。向きがあれば、向いている方向が上になる", async () => {
    const { screenAngle } = await import("./Radar");
    expect(screenAngle(1, null)).toBe(1);
    expect(screenAngle(Math.PI / 2, 90)).toBeCloseTo(0);
    expect(screenAngle(0, 90)).toBeCloseTo(-Math.PI / 2);
  });
});

describe("reactionOf(序盤の反応)", () => {
  it("向きが合うほど大きく、近いほどさらに大きい", async () => {
    const { reactionOf } = await import("./Radar");
    const facing = reactionOf(300, 0, 0).size;
    const side = reactionOf(300, 0, 90).size;
    const back = reactionOf(300, 0, 180).size;
    expect(facing).toBeGreaterThan(side);
    expect(side).toBeGreaterThan(back);
    expect(reactionOf(50, 0, 0).size).toBeGreaterThan(facing);
    expect(reactionOf(50, 0, 180).size).toBeGreaterThan(reactionOf(500, 0, 180).size);
  });
  it("正面・近距離で、ほぼ最大。遠くて後ろ向きで、最小に近い", async () => {
    const { reactionOf } = await import("./Radar");
    expect(reactionOf(0, 1, (1 * 180) / Math.PI).size).toBeCloseTo(1, 1);
    expect(reactionOf(1000, 0, 180).size).toBeLessThan(0.05);
  });
  it("向きが取れるときは、図を回さず、光の円だけを描く", () => {
    const ctx = { ...stubCanvas(), moveTo: vi.fn(), lineTo: vi.fn(), lineCap: "" };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    render(<Radar distance={100} bearing={1} heading={30} simple />);
    expect(ctx.createRadialGradient).toHaveBeenCalled();
    expect(ctx.lineTo).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
  });
});
