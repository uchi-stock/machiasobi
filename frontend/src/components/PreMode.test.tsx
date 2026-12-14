import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as shot from "../screenshot";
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
    expect(shareTextOf(C)).toBe("仙川で遊ぶ #仙川謎解き #おらほ祭り https://example.com/next");
    // すでに入っているときは、重複させない
    expect(shareTextOf({ ...C, requiredHashtags: ["#おらほ祭り", "#仙川謎解き"] })).toBe("仙川で遊ぶ #おらほ祭り #仙川謎解き https://example.com/next");
    expect(xIntentUrl(C)).toBe("https://x.com/intent/post?text=" + encodeURIComponent("仙川で遊ぶ #仙川謎解き #おらほ祭り https://example.com/next"));
  });

  it("お題・文面・レーダーの状態を出し、Xのリンクは安全な属性つき", async () => {
    stubApi({ "/share/campaigns": () => ({ campaigns: [C], radar: true }) });
    render(<PreMode />);
    expect(await screen.findByText("プレ参加のお題")).toBeInTheDocument();
    expect(screen.getByText(/お題: 仙川で見つけた好きな場所を撮ろう/)).toBeInTheDocument();
    expect(screen.getByLabelText(/投稿の文面/)).toHaveValue("仙川で遊ぶ #仙川謎解き #おらほ祭り https://example.com/next?src=ig-share"); // 欄の文面は、経路(ig-share)つき(#413)
    expect(document.querySelector("#radar-status strong")?.textContent).toContain("距離つき");
    const a = document.getElementById("s-pre1-x") as HTMLAnchorElement;
    expect(a.href).toContain("https://x.com/intent/post?text=");
    expect(decodeURIComponent(a.href)).toContain("https://example.com/next?src=x-share"); // Xには、x-shareの経路を付ける(#413)
    expect(a.rel).toContain("noopener");
  });

  it("お題が無いときは、その旨を出す", async () => {
    stubApi({ "/share/campaigns": () => ({ campaigns: [], radar: false }) });
    render(<PreMode />);
    expect(await screen.findByText("いま受け付けているお題は、ありません。")).toBeInTheDocument();
  });

  it("URLを出すと、結果のメッセージを出し、レーダーを距離つきにする", async () => {
    let sent: unknown;
    stubApi({
      "/share/campaigns": () => ({ campaigns: [C], radar: false }),
      "/share/submit": (init) => { sent = JSON.parse(String(init?.body)); return { status: "SUCCESS", radar: true, message: "シェアを確認しました。当日、レーダーで、距離もわかるようになります！" }; },
    });
    render(<PreMode />);
    const input = await screen.findByLabelText(/投稿のURLを貼って/);
    fireEvent.change(input, { target: { value: " https://x.com/a/status/1 " } });
    fireEvent.click(screen.getByRole("button", { name: "URLを出す" }));
    expect(await screen.findByText("シェアを確認しました。当日、レーダーで、距離もわかるようになります！")).toBeInTheDocument();
    expect(sent).toEqual({ campaignId: "pre1", postUrl: "https://x.com/a/status/1" });
    await waitFor(() => expect(document.querySelector("#radar-status strong")?.textContent).toContain("距離つき"));
  });

  it("確認できなかったとき（PENDING・REJECTED）は、レーダーを変えず、メッセージを出す", async () => {
    stubApi({
      "/share/campaigns": () => ({ campaigns: [C], radar: false }),
      "/share/submit": () => ({ status: "PENDING", message: "投稿を確認できませんでした。時間をおいて、もう一度試してください。" }),
    });
    render(<PreMode />);
    fireEvent.change(await screen.findByLabelText(/投稿のURLを貼って/), { target: { value: "https://x.com/a/status/1" } });
    fireEvent.click(screen.getByRole("button", { name: "URLを出す" }));
    expect(await screen.findByText(/時間をおいて/)).toBeInTheDocument();
    expect(document.querySelector("#radar-status strong")?.textContent).toContain("方向だけ");
  });

  it("URLが空のときは、送れない。コピーは、端末の機能があるときだけ", async () => {
    stubApi({ "/share/campaigns": () => ({ campaigns: [C], radar: false }) });
    const orig = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    render(<PreMode />);
    expect(await screen.findByRole("button", { name: "URLを出す" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "文面をコピーする" })).toBeNull();
    if (orig) Object.defineProperty(navigator, "clipboard", orig); else delete (navigator as unknown as Record<string, unknown>).clipboard;
  });

  it("Instagram: スクリーンショットを縮めて送る。承認待ちなら、レーダーは変えず、その旨を出す(エラー扱いにしない)", async () => {
    let sent: Record<string, unknown> = {};
    vi.spyOn(shot, "shrinkImage").mockResolvedValue({ image: "QUJD", mime: "image/jpeg" });
    stubApi({
      "/share/campaigns": () => ({ campaigns: [C], radar: false }),
      "/share/screenshot": (init) => { sent = JSON.parse(String(init?.body)); return { status: "MANUAL_REVIEW", message: "スクリーンショットを受け付けました。確認ができたら、当日のレーダーが使えるようになります。" }; },
    });
    render(<PreMode />);
    const input = await screen.findByLabelText(/スクリーンショットを選ぶ/);
    fireEvent.change(input, { target: { files: [new File(["x"], "a.png", { type: "image/png" })] } });
    const msg = await screen.findByText(/確認ができたら/);
    expect(msg.className).toBe("ok");
    expect(sent).toEqual({ campaignId: "pre1", image: "QUJD", mime: "image/jpeg" });
    expect(document.querySelector("#radar-status strong")?.textContent).toContain("方向だけ");
  });

  it("Instagram: 解放されたらレーダーを距離つきにする。縮められない端末では、理由を出す", async () => {
    const spy = vi.spyOn(shot, "shrinkImage").mockResolvedValue({ image: "QUJD", mime: "image/jpeg" });
    stubApi({
      "/share/campaigns": () => ({ campaigns: [C], radar: false }),
      "/share/screenshot": () => ({ status: "SUCCESS", radar: true, message: "シェアを確認しました。当日、レーダーで、距離もわかるようになります！" }),
    });
    render(<PreMode />);
    const file = new File(["x"], "a.png", { type: "image/png" });
    fireEvent.change(await screen.findByLabelText(/スクリーンショットを選ぶ/), { target: { files: [file] } });
    await waitFor(() => expect(document.querySelector("#radar-status strong")?.textContent).toContain("距離つき"));
    spy.mockRejectedValue(new Error("この端末では、画像を縮められません。"));
    fireEvent.change(screen.getByLabelText(/スクリーンショットを選ぶ/), { target: { files: [file] } });
    expect(await screen.findByText(/画像を縮められません/)).toBeInTheDocument();
  });
});
