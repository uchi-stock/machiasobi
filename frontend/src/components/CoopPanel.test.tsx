import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { CoopPanel } from "./CoopPanel";

const room = { members: 0, need: 2, rounds: 0, count: 3 };

function stubApi(out: Record<string, unknown>) {
  vi.stubGlobal("DeviceMotionEvent", undefined);
  localStorage.setItem("machiasobi-token", "tok");
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const p = String(url).replace(/^.*\/\//, "").replace(/^[^/]*/, "");
    const v = out[p];
    return { ok: true, json: async () => (typeof v === "function" ? (v as (i?: RequestInit) => unknown)(init) : v ?? {}) } as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("CoopPanel", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("開くと、ボタンなしで状態を見はじめ、そろったら解決を知らせる", async () => {
    let polls = 0;
    stubApi({
      "/coop/auto/state": () => (++polls < 2 ? { ...room, members: 1, rounds: 1 } : { ...room, rounds: 3, done: true }),
      "/coop/auto/finish": { correct: true, role: "x" },
    });
    const onSolved = vi.fn();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<CoopPanel count={3} onSolved={onSolved} />);
    expect(screen.queryByText("合言葉をつくって、仲間を待つ")).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(3500); });
    expect(onSolved).toHaveBeenCalledWith({ correct: true, role: "x" });
  });

  it("せーの!のタップで、合図を送る", async () => {
    const fetchMock = stubApi({ "/coop/auto/state": room, "/coop/auto/pulse": { ...room, members: 1 } });
    render(<CoopPanel count={3} onSolved={() => {}} />);
    fireEvent.click(screen.getByText(/せーの!/));
    expect(await screen.findByText(/いま 1 \/ 2 人が振っている/)).toBeInTheDocument();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls.some(([u, init]) => String(u).endsWith("/coop/auto/pulse") && init?.method === "POST")).toBe(true);
  });

  it("通信に失敗したら、メッセージを出す", async () => {
    vi.stubGlobal("DeviceMotionEvent", undefined);
    localStorage.setItem("machiasobi-token", "tok");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({ message: "つながりません" }) }) as Response));
    render(<CoopPanel count={3} onSolved={() => {}} />);
    expect(await screen.findByText("つながりません")).toBeInTheDocument();
  });
});
