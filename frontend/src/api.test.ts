import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, lsGet, lsSet } from "./api";

const res = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;

describe("api", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("初回はセッションを作り、トークンを保存して、Bearerで送る", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(res({ token: "tok123" }))
      .mockResolvedValueOnce(res({ ok: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await api("/state", "GET")).toEqual({ ok: 1 });
    expect(localStorage.getItem("machiasobi-token")).toBe("tok123");
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer tok123");
  });

  it("2回目以降は、保存したトークンを使う", async () => {
    localStorage.setItem("machiasobi-token", "saved");
    const fetchMock = vi.fn().mockResolvedValue(res({ ok: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    await api("/x", "POST", { a: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ a: 1 }));
  });

  it("失敗したら、サーバーのメッセージで例外にする", async () => {
    localStorage.setItem("machiasobi-token", "saved");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res({ message: "だめ" }, false)));
    await expect(api("/x", "GET")).rejects.toThrow("だめ");
  });

  it("保存できない環境でも、例外を出さない", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } });
    expect(lsGet("k")).toBeNull();
    expect(() => lsSet("k", "v")).not.toThrow();
  });
});
