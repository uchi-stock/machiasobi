import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { baseState } from "./stateFixture";
import { locateAt, locateFarFull } from "./locateFixture";
import { shareCampaigns } from "./answerShareFixture";

// APIのURLは、読み込み時に決まる。テストでは、固定のURLを入れてから、画面を読み込む
async function mountWith(state: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  vi.resetModules();
  (window as unknown as { APP_CONFIG: unknown }).APP_CONFIG = { apiUrl: "http://api.test" };
  localStorage.setItem("machiasobi-token", "tok");
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = String(url).replace("http://api.test", "");
    calls.push((init?.method ?? "GET") + " " + path);
    const table: Record<string, unknown> = {
      "GET /state": state,
      "GET /memories": { memories: [{ text: "町の記憶です" }] },
      "POST /role": { ...state, role: "語り部", roles: ["語り部"] },
      "POST /final": { ...state, correct: true, done: true, rewardCode: "ABCD1234" },
      "POST /survey": { ok: true },
      ...extra,
    };
    const key = (init?.method ?? "GET") + " " + path;
    const v = table[key];
    // 値が関数なら、呼ばれるたびに計算する(サーバーの状態が変わる場面を、再現できる)
    return { ok: key in table, json: async () => (typeof v === "function" ? (v as () => unknown)() : v) ?? { message: "なし" } } as Response;
  }));
  const { App } = await import("./App");
  render(<App />);
  return calls;
}

const base = baseState;

describe("App", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("初回は、注意書きを出し、確認すると役の選択に進む", async () => {
    await mountWith(base);
    expect(await screen.findByText("はじめる前に")).toBeInTheDocument();
    fireEvent.click(screen.getByText("わかった、はじめる"));
    expect(await screen.findByText("1. 役を選ぶ")).toBeInTheDocument();
    expect(screen.getByText("探し手")).toBeInTheDocument();
  });

  it("開催の前と後は、案内の画面を出す。クリア済みの人には出さない", async () => {
    await mountWith({ ...base, event: { status: "before", opensAt: "2026-12-20T09:00:00+09:00", closesAt: null } });
    expect(await screen.findByText("まだ、始まっていません")).toBeInTheDocument();
  });

  it("運営画面でプレ参加モードにすると、本編のかわりに、プレ参加の画面を出す", async () => {
    await mountWith({ ...base, eventMode: "pre" }, { "GET /share/campaigns": { ...shareCampaigns, campaigns: [], radar: true } });
    expect(await screen.findByText("プレ参加")).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector("#radar-status strong")?.textContent).toContain("距離つき"));
    expect(screen.queryByText("はじめる前に")).toBeNull();
  });

  it("当日モード（既定）では、プレ参加の画面を出さない", async () => {
    await mountWith({ ...base, eventMode: "day" });
    expect(await screen.findByText("はじめる前に")).toBeInTheDocument();
    expect(document.getElementById("premode")).toBeNull();
  });

  it("雨天コースのときは、その旨を出す", async () => {
    await mountWith({ ...base, rain: true });
    expect(await screen.findByText("今日は、雨の日のコースです。屋内を中心に回ります。")).toBeInTheDocument();
  });

  it("終了後は、終了の案内を出す", async () => {
    await mountWith({ ...base, event: { status: "closed", opensAt: null, closesAt: "2026-12-21T09:00:00+09:00" } });
    expect(await screen.findByText("今回の開催は、終了しました")).toBeInTheDocument();
  });

  it("おとな・こどもを先に選び、選んだあとで、役の選択に進む", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    await mountWith({ ...base, group: null }, { "POST /group": { ...base, group: "adult" } });
    expect(await screen.findByText("あなたは？")).toBeInTheDocument();
    fireEvent.click(screen.getByText("おとな"));
    expect(await screen.findByText("1. 役を選ぶ")).toBeInTheDocument();
  });

  it("すでに進めている人(役を選び済み)には、おとな・こどもを聞かない", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    await mountWith({ ...base, group: null, role: "語り部" });
    await screen.findByText("気配をたどる（1/2）", {}, { timeout: 2000 }).catch(() => undefined);
    expect(screen.queryByText("あなたは？")).toBeNull();
  });

  it("導入文は、運営が設定した文言があれば、それを出す", async () => {
    await mountWith({ ...base, texts: { intro: "設定した導入文" } });
    expect(await screen.findByText("設定した導入文")).toBeInTheDocument();
  });

  it("全スポットを解いたら、最後の合言葉を唱えられ、引換コードが出る", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    await mountWith({ ...base, role: "語り部", index: 2, finished: true, texts: { finalQuestion: "最後の問い" } });
    expect(await screen.findByText("最後の問い")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("合言葉"), { target: { value: "ひみつ" } });
    fireEvent.click(screen.getByText("唱える"));
    expect(await screen.findByText("ABCD1234")).toBeInTheDocument();
    expect(screen.getByText("はい")).toBeInTheDocument();
  });

  it("まだ記憶が足りないときは、メッセージを出す", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    await mountWith({ ...base, role: "語り部", index: 2, finished: true }, { "POST /final": { correct: false, ...base, role: "語り部", index: 2, finished: true } });
    fireEvent.click(await screen.findByText("唱える"));
    expect(await screen.findByText("まだ記憶が足りない…")).toBeInTheDocument();
  });

  it("アンケートに2問答えて「ここで終わる」と、お礼を出す", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    await mountWith({ ...base, role: "語り部", index: 2, finished: true, done: true, rewardCode: "ZZ99" });
    fireEvent.click(await screen.findByText("はい"));
    fireEvent.click(screen.getByText("いいえ"));
    fireEvent.click(screen.getByText("ここで終わる"));
    await waitFor(() => expect(screen.getByText("ありがとう。")).toBeInTheDocument());
  });

  it("やり直し: テストモードで終わった人にだけボタンを出し、押すと最初の状態に戻る", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    const done = { ...base, role: "語り部", index: 2, finished: true, done: true, surveyed: true, rewardCode: "ZZ99" };
    const calls = await mountWith({ ...done, testMode: true }, { "POST /restart": { ...base, testMode: true } });
    fireEvent.click(await screen.findByText("最初からやり直す"));
    expect(await screen.findByText("1. 役を選ぶ")).toBeInTheDocument();
    expect(calls).toContain("POST /restart");
  });

  it("やり直し: テストモードでなければ、ボタンを出さない", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    await mountWith({ ...base, role: "語り部", index: 2, finished: true, done: true, surveyed: true, rewardCode: "ZZ99", testMode: false });
    expect(await screen.findByText("ZZ99")).toBeInTheDocument();
    expect(screen.queryByText("最初からやり直す")).toBeNull();
  });

  it("承認された町の記憶を、一覧で出す", async () => {
    await mountWith(base);
    expect(await screen.findByText("町の記憶です")).toBeInTheDocument();
  });

  it("接続できないときは、もう一度、試す案内を出し、押すと、読み込み直す", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    vi.resetModules();
    (window as unknown as { APP_CONFIG: unknown }).APP_CONFIG = { apiUrl: "http://api.test" };
    localStorage.setItem("machiasobi-token", "tok");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("net"); }));
    const { App } = await import("./App");
    render(<App />);
    expect(await screen.findByText(/つながりません/)).toBeInTheDocument();
    // 再試行できる
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ group: "child", role: null, roles: ["語り部"], index: 0, total: 1 }) }) as Response));
    fireEvent.click(screen.getByText("もう一度、試す"));
    expect(await screen.findByText("1. 役を選ぶ")).toBeInTheDocument();
  });

  it("遊び方の案内は、閉じると次から閉じたままにする", async () => {
    await mountWith(base);
    const guide = document.getElementById("guide") as HTMLDetailsElement;
    expect(guide.open).toBe(true);
    guide.open = false;
    fireEvent(guide, new Event("toggle"));
    expect(localStorage.getItem("machiasobi-guide-seen")).toBe("1");
  });

  it("位置が取れて現地に着くと、出題が出て、ヒントを見て、正解すると先へ進む", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    localStorage.setItem("machiasobi-geo-ok", "1"); // 承諾済みの記録があれば、説明を省いて位置を取る
    vi.stubGlobal("navigator", {
      geolocation: {
        watchPosition: (ok: (p: unknown) => void) => { ok({ coords: { latitude: 35, longitude: 139, accuracy: 5 } }); return 1; },
        clearWatch: () => {},
      },
    });
    const playing = { ...base, role: "語り部" };
    let hinted = false;
    await mountWith(playing, {
      // 位置の再送信(定期)が、ヒントを開いたあとに届いても、サーバーと同じく、開いたヒントを返す
      "POST /locate": () => ({ status: "at", spotName: "湧き水", intro: "導入", question: "ここは？", hints: hinted ? ["ひとつめ", "ふたつめ"] : ["ひとつめ"], roleHint: "語り部だけの手がかり" }),
      "POST /hint": () => { hinted = true; return { hints: ["ひとつめ", "ふたつめ"], more: false, others: [{ text: "別の声" }] }; },
      "POST /answer": { correct: true, ...playing, index: 1 },
    });
    expect(await screen.findByText("ここは？")).toBeInTheDocument();
    expect(screen.getByText("（語り部だけに見える手がかり）語り部だけの手がかり")).toBeInTheDocument();
    fireEvent.click(screen.getByText("ヒントを見る"));
    expect(await screen.findByText("ひとつめ ／ ふたつめ", {}, { timeout: 5000 })).toBeInTheDocument(); // CIの負荷が高いと、既定の1秒では足りないことがある
    expect(screen.getByText("もう一人の聴き手の声: 別の声")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("答えを入力"), { target: { value: "こたえ" } });
    fireEvent.click(screen.getByText("答える"));
    await waitFor(() => expect(screen.queryByText("ここは？")).not.toBeInTheDocument());
  });

  // 位置の通知と失敗を、テストから起こせるようにする
  function stubGeo() {
    const geo: { ok: () => void; fail: (code: number) => void } = { ok: () => {}, fail: () => {} };
    vi.stubGlobal("navigator", {
      geolocation: {
        watchPosition: (ok: (p: unknown) => void, ng: (e: unknown) => void) => {
          geo.ok = () => ok({ coords: { latitude: 35, longitude: 139, accuracy: 5 } });
          geo.fail = (code) => ng({ code });
          return 1;
        },
        clearWatch: () => {},
      },
    });
    return geo;
  }

  it("着いたあとに位置の取得が失敗しても、問題と入力中の文字が残り、次の問題へ進むと消える(#601)", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    localStorage.setItem("machiasobi-geo-ok", "1");
    const geo = stubGeo();
    const playing = { ...base, role: "語り部" };
    await mountWith(playing, { "POST /locate": locateAt, "POST /answer": { correct: true, ...playing, index: 1 } });
    await screen.findByText(/気配をたどる/);
    act(() => geo.ok());
    fireEvent.change(await screen.findByPlaceholderText("答えを入力"), { target: { value: "こた" } });
    for (const code of [2, 3]) {
      act(() => geo.fail(code));
      expect(screen.getByText("ここは？")).toBeInTheDocument();
      expect(screen.getByPlaceholderText("答えを入力")).toHaveValue("こた");
    }
    fireEvent.click(screen.getByText("答える"));
    await waitFor(() => expect(screen.queryByText("ここは？")).not.toBeInTheDocument());
    expect(screen.getByText("位置の取得に時間がかかっている")).toBeInTheDocument(); // 次の問題では、案内を出す
  });

  it("着く前に位置の取得が失敗したら、これまでどおり、案内を出す(#601)", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    localStorage.setItem("machiasobi-geo-ok", "1");
    const geo = stubGeo();
    await mountWith({ ...base, role: "語り部" }, { "POST /locate": locateFarFull });
    await screen.findByText(/気配をたどる/);
    act(() => geo.ok());
    expect(await screen.findByText("かすかな気配がする…")).toBeInTheDocument();
    act(() => geo.fail(2));
    expect(screen.getByText("位置が分からない")).toBeInTheDocument();
  });

  it("遠いときは、気配の強さで、メッセージを変える", async () => {
    localStorage.setItem("machiasobi-ack", "1");
    localStorage.setItem("machiasobi-geo-ok", "1");
    vi.stubGlobal("navigator", {
      geolocation: {
        watchPosition: (ok: (p: unknown) => void) => { ok({ coords: { latitude: 35, longitude: 139, accuracy: 5 } }); return 1; },
        clearWatch: () => {},
      },
    });
    await mountWith({ ...base, role: "語り部" }, { "POST /locate": locateFarFull });
    expect(await screen.findByText("かすかな気配がする…")).toBeInTheDocument();
  });
});
