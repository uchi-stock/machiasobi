import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PreMode, shareTextOf, xIntentUrl, type Campaign } from "./PreMode";

const C: Campaign = { id: "pre1", name: "プレ参加のお題", prompt: "仙川で見つけた好きな場所を撮ろう", targetSns: "ANY", requiredText: "仙川で遊ぶ", requiredHashtags: ["#仙川謎解き"], requiredUrl: "https://example.com/next", points: 100, maxPerUser: 2 };

function stubApi(routes: Record<string, (init?: RequestInit) => unknown>) {
  localStorage.setItem("machiasobi-token", "tok");
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^.*\/\/[^/]*/, "");
    const v = routes[path] ? routes[path](init) : {};
    return { ok: true, status: 200, json: async () => v } as Response;
  });
  vi.stubGlobal("fetch", f);
  return f;
}

describe("PreMode", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("文面と、Xの投稿画面へのリンクを作る", () => {
    expect(shareTextOf(C)).toBe("仙川で遊ぶ #仙川謎解き https://example.com/next");
    expect(xIntentUrl(C)).toBe("https://x.com/intent/post?text=" + encodeURIComponent("仙川で遊ぶ #仙川謎解き https://example.com/next"));
  });

  it("お題・文面・ポイントを出し、Xのリンクは安全な属性つき", async () => {
    stubApi({ "/share/campaigns": () => ({ campaigns: [C], totalPoints: 30 }) });
    render(<PreMode />);
    expect(await screen.findByText("プレ参加のお題")).toBeInTheDocument();
    expect(screen.getByText(/お題: 仙川で見つけた好きな場所を撮ろう/)).toBeInTheDocument();
    expect(screen.getByLabelText(/投稿の文面/)).toHaveValue("仙川で遊ぶ #仙川謎解き https://example.com/next");
    expect(document.querySelector("#points strong")?.textContent).toBe("30");
    const a = document.getElementById("s-pre1-x") as HTMLAnchorElement;
    expect(a.href).toContain("https://x.com/intent/post?text=");
    expect(a.rel).toContain("noopener");
  });

  it("お題が無いときは、その旨を出す", async () => {
    stubApi({ "/share/campaigns": () => ({ campaigns: [], totalPoints: 0 }) });
    render(<PreMode />);
    expect(await screen.findByText("いま受け付けているお題は、ありません。")).toBeInTheDocument();
  });

  it("URLを出すと、結果のメッセージとポイントを更新する", async () => {
    let sent: unknown;
    stubApi({
      "/share/campaigns": () => ({ campaigns: [C], totalPoints: 0 }),
      "/share/submit": (init) => { sent = JSON.parse(String(init?.body)); return { status: "SUCCESS", pointsAwarded: 100, totalPoints: 100, message: "シェアを確認しました。100ポイント獲得！" }; },
    });
    render(<PreMode />);
    const input = await screen.findByLabelText(/投稿のURLを貼って/);
    fireEvent.change(input, { target: { value: " https://x.com/a/status/1 " } });
    fireEvent.click(screen.getByRole("button", { name: "URLを出す" }));
    expect(await screen.findByText("シェアを確認しました。100ポイント獲得！")).toBeInTheDocument();
    expect(sent).toEqual({ campaignId: "pre1", postUrl: "https://x.com/a/status/1" });
    await waitFor(() => expect(document.querySelector("#points strong")?.textContent).toBe("100"));
  });

  it("確認できなかったとき（PENDING・REJECTED）は、ポイントを変えず、メッセージを出す", async () => {
    stubApi({
      "/share/campaigns": () => ({ campaigns: [C], totalPoints: 5 }),
      "/share/submit": () => ({ status: "PENDING", message: "投稿を確認できませんでした。時間をおいて、もう一度試してください。" }),
    });
    render(<PreMode />);
    fireEvent.change(await screen.findByLabelText(/投稿のURLを貼って/), { target: { value: "https://x.com/a/status/1" } });
    fireEvent.click(screen.getByRole("button", { name: "URLを出す" }));
    expect(await screen.findByText(/時間をおいて/)).toBeInTheDocument();
    expect(document.querySelector("#points strong")?.textContent).toBe("5");
  });

  it("URLが空のときは、送れない。コピーは、端末の機能があるときだけ", async () => {
    stubApi({ "/share/campaigns": () => ({ campaigns: [C], totalPoints: 0 }) });
    const orig = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    render(<PreMode />);
    expect(await screen.findByRole("button", { name: "URLを出す" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "文面をコピーする" })).toBeNull();
    if (orig) Object.defineProperty(navigator, "clipboard", orig); else delete (navigator as unknown as Record<string, unknown>).clipboard;
  });
});
