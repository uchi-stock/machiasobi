import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as apiMod from "../api";
import { SHARE_IMAGE_URL } from "../share";
import { APP_WAIT_MS, INSTAGRAM_APP_URL, INSTAGRAM_URL, ShareLinks, xShareUrl } from "./ShareLinks";

// jsdomは、ページ移動を実装していない。hrefへの代入だけを受ける置き物にする
function mockLocation() {
  const loc = { href: "" };
  Object.defineProperty(window, "location", { value: loc, configurable: true });
  return loc;
}
const TEXT = "仙川で遊ぶ #仙川謎解き https://example.com/next";

describe("ShareLinks", () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }); });

  it("アイコンは、XとInstagramの2つだけ(Threads・LINEは無い)", () => {
    const { container } = render(<ShareLinks text={TEXT} idPrefix="t" />);
    expect(container.querySelectorAll("svg")).toHaveLength(2);
    expect(document.getElementById("t-threads")).toBeNull();
    expect(document.getElementById("t-line")).toBeNull();
  });
  it("Xは、文面をエンコードして入れた投稿画面を、別タブで開く", () => {
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    const a = document.getElementById("t-x") as HTMLAnchorElement;
    expect(a.href).toBe(xShareUrl(TEXT));
    expect(a.href).toBe("https://x.com/intent/post?text=" + encodeURIComponent(TEXT));
    expect(a.target).toBe("_blank");
    expect(a.rel).toContain("noopener");
    expect(a.getAttribute("aria-label")).toBe("Xで投稿する");
  });
  it("Instagramは、文面をコピーし、アプリを開く。アプリが開かなければ、待ってからサイトを開く", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const loc = mockLocation();
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    fireEvent.click(document.getElementById("t-instagram") as HTMLElement);
    await waitFor(() => expect(loc.href).toBe(INSTAGRAM_APP_URL));
    expect(writeText).toHaveBeenCalledWith(TEXT);
    expect(document.getElementById("t-msg")?.textContent).toContain("コピーしました");
    expect(open).not.toHaveBeenCalled();
    vi.advanceTimersByTime(APP_WAIT_MS + 10);
    expect(open).toHaveBeenCalledWith(INSTAGRAM_URL, "_blank", "noopener,noreferrer");
    vi.useRealTimers();
  });
  it("アプリが開いて、この画面が裏に回ったときは、サイトを開かない", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    mockLocation();
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    fireEvent.click(document.getElementById("t-instagram") as HTMLElement);
    await vi.advanceTimersByTimeAsync(APP_WAIT_MS + 10);
    expect(open).not.toHaveBeenCalled();
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    vi.useRealTimers();
  });
  it("クリップボードが無い端末でも、例外を出さず、案内を出す", async () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    const loc = mockLocation();
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    fireEvent.click(document.getElementById("t-instagram") as HTMLElement);
    await waitFor(() => expect(loc.href).toBe(INSTAGRAM_APP_URL));
    expect(document.getElementById("t-msg")?.textContent).toContain("コピーしてください");
  });
  it("共有アイコンを押すと、押した数を数える。数えられなくても、共有は止めない", () => {
    const spy = vi.spyOn(apiMod, "api").mockRejectedValue(new Error("通信できない"));
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    const a = document.getElementById("t-x") as HTMLAnchorElement;
    a.addEventListener("click", (e) => e.preventDefault()); // jsdomは、リンク先へ移動しない
    fireEvent.click(a);
    expect(spy).toHaveBeenCalledWith("/share/click", "POST", { sns: "x", src: null }); // 経路がなければ、nullを送る(サーバーで direct になる)(#413)
  });
});

describe("ShareLinks: 画像(#394)", () => {
  afterEach(() => { vi.restoreAllMocks(); Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true }); });

  it("「画像を保存」のリンクは、いつも出る。画像は、サイトに置いたものを指す", () => {
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    const a = document.getElementById("t-image") as HTMLAnchorElement;
    expect(a.getAttribute("href")).toBe(SHARE_IMAGE_URL);
    expect(a.hasAttribute("download")).toBe(true);
  });
  it("共有メニューが使えない端末(iPhoneのLINE内など)では、ボタンを出さず、例外も出ない", () => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true });
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    expect(document.getElementById("t-sheet")).toBeNull();
  });
  it("共有メニューが使えるときは、画像を取って、文面と一緒に渡す", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ blob: () => Promise.resolve(new Blob(["x"], { type: "image/png" })) }));
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    fireEvent.click(document.getElementById("t-sheet") as HTMLElement);
    await waitFor(() => expect(share).toHaveBeenCalled());
    const arg = share.mock.calls[0][0] as { files: File[]; text: string };
    expect(arg.files[0].name).toBe("sengawa-share.png");
    expect(arg.text).toBe(TEXT);
    vi.unstubAllGlobals();
  });
  it("画像を共有できない端末のときは、共有を呼ばず、保存を案内する", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    Object.defineProperty(navigator, "canShare", { value: () => false, configurable: true });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ blob: () => Promise.resolve(new Blob(["x"], { type: "image/png" })) }));
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    fireEvent.click(document.getElementById("t-sheet") as HTMLElement);
    await waitFor(() => expect(document.getElementById("t-msg")?.textContent).toContain("画像を保存"));
    expect(share).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it("共有メニューを閉じただけ(AbortError)なら、何も言わない", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("x", "AbortError"));
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ blob: () => Promise.resolve(new Blob(["x"], { type: "image/png" })) }));
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    fireEvent.click(document.getElementById("t-sheet") as HTMLElement);
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(document.getElementById("t-msg")).toBeNull();
    vi.unstubAllGlobals();
  });
});
