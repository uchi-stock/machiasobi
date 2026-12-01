import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ActionPanel } from "./ActionPanel";

describe("ActionPanel", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("センサーが使えない端末では、タップで進められ、数え終えると解決を知らせる", async () => {
    vi.stubGlobal("DeviceMotionEvent", undefined); // センサー非対応
    localStorage.setItem("machiasobi-token", "tok");
    let done = 0;
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      return { ok: true, json: async () => (body.phase === "done" ? { correct: true } : {}) } as Response;
    }));
    const onSolved = vi.fn();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ActionPanel action={{ type: "shake", count: 2 }} onSolved={(s) => { done++; onSolved(s); }} />);
    expect(screen.getByText("はじめる")).toBeInTheDocument();
    fireEvent.click(screen.getByText("はじめる"));
    const tap = await screen.findByText("センサーを使わず、タップで進める");
    fireEvent.click(tap);
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    fireEvent.click(tap);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(done).toBe(1);
    expect(onSolved).toHaveBeenCalledWith({ correct: true });
  });

  it("音のオン・オフを切り替えられる", () => {
    render(<ActionPanel action={{ type: "still", seconds: 3 }} onSolved={() => {}} />);
    fireEvent.click(screen.getByText("🔊 音: オン"));
    expect(screen.getByText("🔇 音: オフ")).toBeInTheDocument();
    fireEvent.click(screen.getByText("🔇 音: オフ"));
  });
});
