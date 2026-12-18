import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Survey } from "./Survey";

// 満足度のアンケート（#349）。2問に答えたら、まとめて1回だけ送る
function stubApi(ok: boolean) {
  localStorage.setItem("machiasobi-token", "tok");
  const f = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => {
    return {
      ok,
      status: ok ? 200 : 500,
      json: async () => (ok ? {} : { message: "送れませんでした" }),
    } as Response;
  });
  vi.stubGlobal("fetch", f);
  return f;
}

describe("Survey", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("2問に答えて「ここで終わる」と、回答をまとめて1回だけ送り、ボタンが消える", async () => {
    const f = stubApi(true);
    render(<Survey />);
    expect(screen.getByText("また、街を歩きたい？")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "はい" }));
    expect(screen.getByText("知らなかった街の話は、あった？")).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "いいえ" }));
    expect(f).not.toHaveBeenCalled(); // 続きを聞くか選ぶまでは、送らない
    fireEvent.click(screen.getByRole("button", { name: "ここで終わる" }));
    expect(await screen.findByText("ありがとう。")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "はい" })).not.toBeInTheDocument();
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toContain("/survey");
    expect(JSON.parse(String(init?.body))).toEqual({ again: true, learned: false });
  });

  it("任意の3問に答えると、選んだ値をまとめて送る。「答えない」の項目は、送らない(#410)", async () => {
    const f = stubApi(true);
    render(<Survey />);
    fireEvent.click(screen.getByRole("button", { name: "はい" }));
    fireEvent.click(screen.getByRole("button", { name: "はい" }));
    fireEvent.click(screen.getByRole("button", { name: "答える" }));
    expect(screen.getByText("だれと来た？")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "家族と" }));
    expect(screen.getByText("住まいは？")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "答えない" }));
    expect(screen.getByText("来たきっかけは？")).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "謎解きが目的" }));
    expect(await screen.findByText("ありがとう。")).toBeInTheDocument();
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toEqual({ again: true, learned: true, companion: "family", purpose: "puzzle" });
  });

  it("送信に失敗したら、理由を出し、もう一度送れる", async () => {
    const f = stubApi(false);
    render(<Survey />);
    fireEvent.click(screen.getByRole("button", { name: "いいえ" }));
    fireEvent.click(screen.getByRole("button", { name: "はい" }));
    fireEvent.click(screen.getByRole("button", { name: "ここで終わる" }));
    expect(await screen.findByText("送れませんでした")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ここで終わる" }));
    await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(2));
  });
});
