import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { CoopPanel } from "./CoopPanel";

const room = { code: "1234", members: 1, need: 2, rounds: 0, count: 3 };

describe("CoopPanel", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("合言葉をつくると、仲間を待つ画面になり、状態を見て、そろったら解決を知らせる", async () => {
    vi.stubGlobal("DeviceMotionEvent", undefined);
    localStorage.setItem("machiasobi-token", "tok");
    let polls = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const p = String(url).replace(/^.*\/\//, "").replace(/^[^/]*/, "");
      const out: Record<string, unknown> = {
        "/coop/open": room,
        "/coop/state": ++polls < 2 ? { ...room, members: 2, rounds: 1 } : { ...room, members: 2, rounds: 3, done: true },
        "/coop/finish": { correct: true, role: "x" },
      };
      return { ok: true, json: async () => out[p] ?? {} } as Response;
    }));
    const onSolved = vi.fn();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<CoopPanel count={3} onSolved={onSolved} />);
    expect(screen.getByText("合言葉をつくって、仲間を待つ")).toBeInTheDocument();
    fireEvent.click(screen.getByText("合言葉をつくって、仲間を待つ"));
    expect(await screen.findByText("合言葉 1234")).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(3500); });
    expect(onSolved).toHaveBeenCalledWith({ correct: true, role: "x" });
  });

  it("合言葉で仲間に加わるとき、入力欄の値を送る", async () => {
    vi.stubGlobal("DeviceMotionEvent", undefined);
    localStorage.setItem("machiasobi-token", "tok");
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => room }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    render(<CoopPanel count={3} onSolved={() => {}} />);
    fireEvent.change(screen.getByPlaceholderText("仲間の合言葉(4けた)"), { target: { value: " 5678 " } });
    fireEvent.click(screen.getByText("合言葉で、仲間に加わる"));
    expect(await screen.findByText("合言葉 1234")).toBeInTheDocument();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls.some(([, init]) => init?.body === JSON.stringify({ code: "5678" }))).toBe(true);
  });

  it("通信に失敗したら、メッセージを出す", async () => {
    vi.stubGlobal("DeviceMotionEvent", undefined);
    localStorage.setItem("machiasobi-token", "tok");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({ message: "満員です" }) }) as Response));
    render(<CoopPanel count={3} onSolved={() => {}} />);
    fireEvent.click(screen.getByText("合言葉をつくって、仲間を待つ"));
    expect(await screen.findByText("満員です")).toBeInTheDocument();
  });
});
