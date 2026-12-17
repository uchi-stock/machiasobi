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

  it("2問に答えると、回答をまとめて送り、ボタンが消える", async () => {
    const f = stubApi(true);
    render(<Survey />);
    expect(screen.getByText("また、街を歩きたい？")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "はい" }));
    expect(screen.getByText("知らなかった街の話は、あった？")).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "いいえ" }));
    expect(await screen.findByText("ありがとう。")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "はい" })).not.toBeInTheDocument();
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toContain("/survey");
    expect(JSON.parse(String(init?.body))).toEqual({ again: true, learned: false });
  });

  it("送信に失敗したら、理由を出し、答え直せる", async () => {
    stubApi(false);
    render(<Survey />);
    fireEvent.click(screen.getByRole("button", { name: "いいえ" }));
    fireEvent.click(screen.getByRole("button", { name: "はい" }));
    expect(await screen.findByText("送れませんでした")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "はい" })).toBeInTheDocument();
  });
});
