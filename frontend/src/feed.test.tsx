import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

describe("useFeed", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("他の参加者の進行を、一定時間だけ出す。次の確認は、前回の時刻から", async () => {
    vi.resetModules();
    (window as unknown as { APP_CONFIG: unknown }).APP_CONFIG = { apiUrl: "http://api.test" };
    localStorage.setItem("machiasobi-token", "tok");
    vi.useFakeTimers();
    const bodies: unknown[] = [];
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init?: RequestInit) => {
      bodies.push(init?.body ? JSON.parse(String(init.body)) : null);
      n += 1;
      const events = n === 2 ? [{ kind: "solved", at: 2 }] : [];
      return { ok: true, json: async () => ({ events, now: 100 * n }) } as Response;
    }));
    const { useFeed } = await import("./feed");
    function Probe() { return <p id="t">{useFeed(true)}</p>; }
    render(<Probe />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText("", { selector: "#t" })).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    expect(screen.getByText("だれかが、謎を解いた")).toBeInTheDocument();
    expect(bodies[1]).toEqual({ since: 100 });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(screen.queryByText("だれかが、謎を解いた")).toBeNull();
  });
});

describe("feedText", () => {
  it("解いた問題の番号が、文面に付く", async () => {
    const { feedText } = await import("./feed");
    expect(feedText("solved", "千", 3)).toBe("千さんが、3問目の謎を解いた");
    expect(feedText("started", "千", 3)).toBe("千さんが、旅を始めた");
  });
});
