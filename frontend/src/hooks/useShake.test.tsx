import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { useShake } from "./useShake";

function Probe({ onShake }: { onShake: () => void }) {
  const { supported } = useShake(onShake);
  return <span>{supported ? "on" : "off"}</span>;
}

describe("useShake", () => {
  it("センサー非対応の環境でも例外を出さない", () => {
    vi.stubGlobal("DeviceMotionEvent", undefined);
    const { getByText } = render(<Probe onShake={() => {}} />);
    expect(getByText("off")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("強い加速度で振ったと判定する", () => {
    vi.stubGlobal("DeviceMotionEvent", class {});
    const onShake = vi.fn();
    render(<Probe onShake={onShake} />);
    const ev = new Event("devicemotion") as Event & { accelerationIncludingGravity: object };
    ev.accelerationIncludingGravity = { x: 20, y: 10, z: 10 };
    window.dispatchEvent(ev);
    expect(onShake).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
