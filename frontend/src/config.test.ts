import { afterEach, describe, expect, it, vi } from "vitest";

// #462: APIのURLは公開時にデプロイが書くconfig.jsがwindow.APP_CONFIGへ入れる。
// 読み込み時点で固定されるため、設定有無ごとの導出をモジュール再読み込みで固定する。
describe("config", () => {
  afterEach(() => {
    delete window.APP_CONFIG;
    vi.resetModules();
  });

  it("APP_CONFIG.apiUrlがあればそれをAPIにする", async () => {
    window.APP_CONFIG = { apiUrl: "https://api.example.test" };
    const { API } = await import("./config");
    expect(API).toBe("https://api.example.test");
  });

  it("APP_CONFIGが無ければ空文字にする（同一オリジン相対）", async () => {
    delete window.APP_CONFIG;
    const { API } = await import("./config");
    expect(API).toBe("");
  });

  it("apiUrlの末尾スラッシュと前後の空白は落とす（パス連結で//にならない）", async () => {
    window.APP_CONFIG = { apiUrl: "  https://api.example.test/api///  " };
    const { API } = await import("./config");
    expect(API).toBe("https://api.example.test/api");
    expect(API + "/state").toBe("https://api.example.test/api/state");
  });

  it("apiUrlがスラッシュだけなら空文字にする（同一オリジン相対）", async () => {
    window.APP_CONFIG = { apiUrl: " / " };
    const { API } = await import("./config");
    expect(API).toBe("");
  });

  it("APP_CONFIGがあってもapiUrlが無ければ空文字にする", async () => {
    window.APP_CONFIG = {};
    const { API } = await import("./config");
    expect(API).toBe("");
  });
});
