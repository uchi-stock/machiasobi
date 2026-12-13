import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ShareLinks } from "./ShareLinks";

describe("ShareLinks", () => {
  it("X・LINE・Threadsの共有URLに、文面をエンコードして入れる", () => {
    render(<ShareLinks text="仙川で遊ぶ #仙川謎解き https://example.com/next" idPrefix="t" />);
    const enc = encodeURIComponent("仙川で遊ぶ #仙川謎解き https://example.com/next");
    expect((document.getElementById("t-x") as HTMLAnchorElement).href).toBe("https://x.com/intent/post?text=" + enc);
    expect((document.getElementById("t-line") as HTMLAnchorElement).href).toBe("https://line.me/R/share?text=" + enc);
    expect((document.getElementById("t-threads") as HTMLAnchorElement).href).toBe("https://www.threads.net/intent/post?text=" + enc);
  });
  it("別タブで開き、opener を渡さない。アイコンには名前が付く", () => {
    render(<ShareLinks text="a" idPrefix="t" />);
    const a = document.getElementById("t-x") as HTMLAnchorElement;
    expect(a.target).toBe("_blank");
    expect(a.rel).toContain("noopener");
    expect(a.getAttribute("aria-label")).toBe("Xで投稿する");
  });
});
