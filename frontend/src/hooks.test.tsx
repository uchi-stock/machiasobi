import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { getSpeechRec, useGeo, useMemories, useShop } from "./hooks";

function geoNav(opts: { permission?: string; watch?: (ok: (p: unknown) => void, err: (e: { code: number }) => void) => void; noPermissionsApi?: boolean }) {
  vi.stubGlobal("navigator", {
    geolocation: { watchPosition: opts.watch ?? (() => 1), clearWatch: vi.fn() },
    permissions: opts.noPermissionsApi ? undefined : { query: async () => ({ state: opts.permission ?? "prompt" }) },
  });
}
const POS = { coords: { latitude: 35, longitude: 139, accuracy: 5 } };

describe("useGeo", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("許可済みなら、説明を出さずに位置を取り、位置を知らせる", async () => {
    geoNav({ permission: "granted", watch: (ok) => ok(POS) });
    const onPos = vi.fn();
    const { result } = renderHook(() => useGeo(true, onPos));
    await waitFor(() => expect(result.current.permOk).toBe(true));
    expect(onPos).toHaveBeenCalledWith({ lat: 35, lng: 139, accuracy: 5 });
    expect(localStorage.getItem("machiasobi-geo-ok")).toBe("1");
  });

  it("拒否されているときは、設定を案内し、やり直せる", async () => {
    geoNav({ permission: "denied" });
    const { result } = renderHook(() => useGeo(true, () => {}));
    await waitFor(() => expect(result.current.denied?.title).toBe("位置情報が許可されていない"));
    act(() => result.current.retry());
    expect(result.current.denied).toBeNull();
  });

  it("未承諾のときは、何もせず、説明とボタンを出せるようにする", async () => {
    geoNav({ permission: "prompt" });
    const { result } = renderHook(() => useGeo(true, () => {}));
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.permOk).toBe(false);
    expect(result.current.denied).toBeNull();
  });

  it("Permissions APIが無い環境でも、承諾の記録があれば、そのまま始める", async () => {
    localStorage.setItem("machiasobi-geo-ok", "1");
    geoNav({ noPermissionsApi: true, watch: (ok) => ok(POS) });
    const { result } = renderHook(() => useGeo(true, () => {}));
    await waitFor(() => expect(result.current.permOk).toBe(true));
  });

  it.each([
    [1, "位置情報が許可されていない"],
    [2, "位置が分からない"],
    [3, "位置の取得に時間がかかっている"],
  ])("取得に失敗したとき(コード%i)は、理由を案内する", async (code, title) => {
    geoNav({ permission: "prompt", watch: (_ok, err) => err({ code }) });
    const { result } = renderHook(() => useGeo(false, () => {}));
    act(() => result.current.startGps());
    expect(result.current.denied?.title).toBe(title);
  });

  it("位置情報に対応しない環境では、例外を出さず、案内する", () => {
    vi.stubGlobal("navigator", {});
    const { result } = renderHook(() => useGeo(false, () => {}));
    act(() => result.current.startGps());
    expect(result.current.denied?.title).toBe("位置情報が使えない");
  });

  it("テスト用の位置では、実際の位置を送らない。実際に戻すと、取得を再開する", () => {
    const watch = vi.fn((ok: (p: unknown) => void) => { ok(POS); return 1; });
    geoNav({ watch });
    const onPos = vi.fn();
    const { result } = renderHook(() => useGeo(false, onPos));
    act(() => result.current.useFake());
    expect(result.current.permOk).toBe(true);
    act(() => result.current.startGps());
    expect(onPos).not.toHaveBeenCalled();
    act(() => result.current.useReal());
    expect(onPos).toHaveBeenCalled();
  });
});

function setApi(url = "http://api.test") {
  vi.resetModules();
  (window as unknown as { APP_CONFIG: unknown }).APP_CONFIG = { apiUrl: url };
}

describe("useShop / useMemories", () => {
  afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); sessionStorage.clear(); });

  it("店のQRから開くと、店主の一言を出し、同じ画面の再読み込みでは、取り直さない", async () => {
    window.history.replaceState({}, "", "/?shop=pan");
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ name: "パン屋", line: "いらっしゃい" }) }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    setApi();
    const { useShop: useShopFresh } = await import("./hooks");
    const first = renderHook(() => useShopFresh());
    await waitFor(() => expect(first.result.current?.name).toBe("パン屋"));
    const second = renderHook(() => useShopFresh());
    await waitFor(() => expect(second.result.current?.line).toBe("いらっしゃい"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("不正な店のidでは、何も取らない", async () => {
    window.history.replaceState({}, "", "/?shop=BAD_ID");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    setApi();
    const { useShop: useShopFresh } = await import("./hooks");
    const { result } = renderHook(() => useShopFresh());
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("承認された記憶を取り、失敗しても、何も出さずに続ける", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ memories: [{ text: "記憶" }] }) }) as Response));
    setApi();
    const { useMemories: fresh } = await import("./hooks");
    const ok = renderHook(() => fresh());
    await waitFor(() => expect(ok.result.current).toEqual([{ text: "記憶" }]));
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("net"); }));
    const ng = renderHook(() => fresh());
    await new Promise((r) => setTimeout(r, 20));
    expect(ng.result.current).toEqual([]);
    expect(typeof useMemories).toBe("function");
    expect(typeof useShop).toBe("function");
  });
});

describe("useLiff", () => {
  afterEach(() => { vi.unstubAllGlobals(); document.head.innerHTML = ""; });

  type Me = { profile: { displayName?: string } | null; needLogin: boolean; staff: boolean; canShare: boolean };
  function label(me: Me): string {
    let head = "…";
    if (me.profile) head = `名前:${me.profile.displayName}`;
    else if (me.needLogin) head = "要ログイン";
    return head + (me.staff ? "/スタッフ" : "") + (me.canShare ? "/共有可" : "");
  }
  async function load(liff: Record<string, unknown>, fetchImpl?: () => Promise<Response>) {
    setApi();
    vi.stubGlobal("liff", liff);
    if (fetchImpl) vi.stubGlobal("fetch", vi.fn(fetchImpl));
    const { useLiff: fresh } = await import("./hooks");
    function P() { return <div>{label(fresh())}</div>; }
    render(<P />);
    const sc = document.head.querySelector("script") as HTMLScriptElement;
    await act(async () => { await sc.onload?.(new Event("load")); });
  }

  it("ログイン済みなら、名前・共有の可否・スタッフかどうかを出す", async () => {
    await load(
      { init: async () => {}, isLoggedIn: () => true, getProfile: async () => ({ displayName: "太郎" }), getAccessToken: () => "t", isApiAvailable: () => true },
      async () => ({ ok: true, json: async () => ({ staff: true }) }) as Response,
    );
    await waitFor(() => expect(screen.getByText("名前:太郎/スタッフ/共有可")).toBeInTheDocument());
  });

  it("未ログインなら、ログインを促す", async () => {
    await load({ init: async () => {}, isLoggedIn: () => false });
    await waitFor(() => expect(screen.getByText("要ログイン")).toBeInTheDocument());
  });

  it("初期化に失敗しても、例外を出さず、遊びを続けられる", async () => {
    await load({ init: async () => { throw new Error("x"); } });
    expect(screen.getByText("…")).toBeInTheDocument();
  });
});

describe("useGeo: 位置情報に対応しない環境", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("例外を出さず、使えない旨を案内する", () => {
    vi.stubGlobal("navigator", {});
    const { result } = renderHook(() => useGeo(true, () => {}));
    act(() => result.current.retry());
    expect(result.current.permOk).toBe(false);
    expect(result.current.denied?.title).toBe("位置情報が使えない");
  });
});

describe("getSpeechRec", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("音声認識に対応する環境でだけ、コンストラクタを返す", () => {
    expect(getSpeechRec()).toBeUndefined();
    class Rec {}
    vi.stubGlobal("webkitSpeechRecognition", Rec);
    expect(getSpeechRec()).toBe(Rec);
  });
});
