import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function load() {
  vi.resetModules();
  (window as unknown as { APP_CONFIG: unknown }).APP_CONFIG = { apiUrl: "http://api.test" };
  return import("./report");
}

describe("reportError", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("種類・メッセージ・場所だけを、APIへ送る。同じ内容は、1回だけ", async () => {
    const f = vi.fn(async () => ({ ok: true }) as Response);
    vi.stubGlobal("fetch", f);
    const { reportError } = await load();
    reportError("api", "POST /x 500", "api");
    reportError("api", "POST /x 500", "api");
    expect(f).toHaveBeenCalledTimes(1);
    const init = (f.mock.calls as unknown as [string, RequestInit][])[0];
    expect(init[0]).toBe("http://api.test/client-error");
    expect(JSON.parse(String(init[1].body))).toEqual({ kind: "api", message: "POST /x 500", where: "api" });
  });

  it("1回の表示で、送る数に上限がある。送れなくても、例外を出さない", async () => {
    const f = vi.fn(async () => { throw new Error("net"); });
    vi.stubGlobal("fetch", f);
    const { reportError } = await load();
    for (let i = 0; i < 10; i++) reportError("exception", "e" + i);
    expect(f).toHaveBeenCalledTimes(5);
  });

  it("未処理の例外と、Promiseの拒否を、拾って報告する", async () => {
    const f = vi.fn(async () => ({ ok: true }) as Response);
    vi.stubGlobal("fetch", f);
    const { installGlobalErrorReporting } = await load();
    installGlobalErrorReporting(window);
    window.dispatchEvent(new ErrorEvent("error", { message: "boom" }));
    const ev = new Event("unhandledrejection") as Event & { reason: unknown };
    ev.reason = { message: "rejected" };
    window.dispatchEvent(ev);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
