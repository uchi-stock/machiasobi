import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { INSTAGRAM_URL, ShareLinks, xShareUrl } from "./ShareLinks";

const TEXT = "仙川で遊ぶ #仙川謎解き https://example.com/next";

describe("ShareLinks", () => {
  afterEach(() => { vi.restoreAllMocks(); Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }); });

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
  it("Instagramは、文面をコピーしてから、Instagramを開く", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    fireEvent.click(document.getElementById("t-instagram") as HTMLElement);
    await waitFor(() => expect(open).toHaveBeenCalledWith(INSTAGRAM_URL, "_blank", "noopener,noreferrer"));
    expect(writeText).toHaveBeenCalledWith(TEXT);
    expect(document.getElementById("t-msg")?.textContent).toContain("コピーしました");
  });
  it("クリップボードが無い端末でも、例外を出さず、Instagramを開く", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<ShareLinks text={TEXT} idPrefix="t" />);
    fireEvent.click(document.getElementById("t-instagram") as HTMLElement);
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(document.getElementById("t-msg")?.textContent).toContain("コピーしてください");
  });
});
