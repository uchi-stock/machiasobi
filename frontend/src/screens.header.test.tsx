import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Header } from "./screens";
import { textOf } from "./texts";

// 運営文言の差し替え（textOf）と、ヘッダーのプロフィール表示を固定する（#462）。
// プロフィール画像はhttpsのURLだけを使い、表示名は30文字までに切り詰める。
describe("textOf（運営文言があればそれを、無ければ標準文言）", () => {
  it("stateが無ければ標準文言を返す", () => {
    expect(textOf(null, "finalTitle")).toBe("最後の合言葉");
    expect(textOf({ texts: {} }, "doneTitle")).toBe("千の釜に水が戻った");
  });

  it("運営が設定した文言があればそちらを返す", () => {
    expect(textOf({ texts: { finalTitle: "合言葉" } }, "finalTitle")).toBe("合言葉");
  });

  it("空文字に設定された文言は、標準文言へ戻さず空のまま返す", () => {
    expect(textOf({ texts: { intro: "" } }, "intro")).toBe("");
  });
});

describe("Header（プロフィール・ログイン・運営リンク）", () => {
  const base = { needLogin: false, staff: false, login: () => {}, intro: "導入文" };

  it("httpsのプロフィール画像と表示名を出す", () => {
    const { container, getByText } = render(
      <Header {...base} profile={{ displayName: "たろう", pictureUrl: "https://example.com/a.png" }} />,
    );
    expect(container.querySelector("#me-img")?.getAttribute("src")).toBe("https://example.com/a.png");
    expect(getByText("たろうさん")).toBeTruthy();
    expect(getByText("導入文")).toBeTruthy();
  });

  it("httpsでない画像URLは使わず、表示名は30文字までに切り詰める", () => {
    const { container } = render(
      <Header {...base} profile={{ displayName: "あ".repeat(40), pictureUrl: "http://example.com/a.png" }} />,
    );
    expect(container.querySelector("#me-img")?.getAttribute("src")).toBeNull();
    expect(container.querySelector("#me-name")?.textContent).toBe(`${"あ".repeat(30)}さん`);
  });

  it("プロフィールが無ければ名前欄を出さず、必要ならログイン・運営リンクを出す", () => {
    const login = vi.fn();
    const { container, getByText } = render(
      <Header {...base} profile={null} needLogin staff login={login} />,
    );
    expect(container.querySelector("#me")).toBeNull();
    fireEvent.click(getByText("LINEでログイン"));
    expect(login).toHaveBeenCalledTimes(1);
    expect(container.querySelector("#staff-link")?.getAttribute("href")).toBe("../staff.html");
  });
});
