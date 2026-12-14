import { beforeEach, describe, expect, it } from "vitest";
import { currentSource, readSource, withSrc } from "./source";

describe("readSource", () => {
  it("?src=を読む。形が合わないものは、読まない", () => {
    expect(readSource("?src=x-share")).toBe("x-share");
    expect(readSource("?src=A%20B")).toBeNull();
    expect(readSource("?src=" + "a".repeat(31))).toBeNull();
    expect(readSource("")).toBeNull();
  });
  it("店先のQR(?shop=)は、qr-<店のID>とみなす。srcがあれば、srcを優先する", () => {
    expect(readSource("?shop=shop-a")).toBe("qr-shop-a");
    expect(readSource("?shop=shop-a&src=flyer-x")).toBe("flyer-x");
    expect(readSource("?shop=" + "a".repeat(28))).toBeNull(); // qr-を足すと30文字を超える
  });
  it("LINEのミニアプリでは、liff.stateの中の?src=も読む", () => {
    expect(readSource("?liff.state=" + encodeURIComponent("?src=line-invite"))).toBe("line-invite");
    expect(readSource("?liff.state=" + encodeURIComponent("/next/?src=line-bot&x=1"))).toBe("line-bot");
    expect(readSource("?liff.state=" + encodeURIComponent("/staff.html"))).toBeNull();
  });
});

describe("currentSource(初回接触)", () => {
  beforeEach(() => { localStorage.clear(); window.history.pushState({}, "", "/"); });
  it("最初に見た経路を残し、あとから上書きしない", () => {
    window.history.pushState({}, "", "/?src=flyer-orahoo");
    expect(currentSource()).toBe("flyer-orahoo");
    window.history.pushState({}, "", "/?src=x-share");
    expect(currentSource()).toBe("flyer-orahoo");
  });
  it("経路がなければ null(何も残さない)", () => {
    expect(currentSource()).toBeNull();
    expect(localStorage.getItem("machiasobi-src")).toBeNull();
  });
});

describe("withSrc", () => {
  it("URLに経路を足す。すでにsrcがあれば変えない。読めないURLは、そのまま", () => {
    expect(withSrc("https://example.com/next", "x-share")).toBe("https://example.com/next?src=x-share");
    expect(withSrc("https://example.com/next?a=1", "x-share")).toBe("https://example.com/next?a=1&src=x-share");
    expect(withSrc("https://example.com/next?src=keep", "x-share")).toBe("https://example.com/next?src=keep");
    expect(withSrc("not a url", "x-share")).toBe("not a url");
  });
});
