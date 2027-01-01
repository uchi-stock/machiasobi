import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

async function mount(r: Record<string, unknown>, routes: Record<string, unknown> = {}) {
  vi.resetModules();
  (window as unknown as { APP_CONFIG: unknown }).APP_CONFIG = { apiUrl: "http://api.test" };
  localStorage.setItem("machiasobi-token", "tok");
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const key = (init?.method ?? "GET") + " " + String(url).replace("http://api.test", "");
    return { ok: key in routes, json: async () => routes[key] ?? { message: "失敗" } } as Response;
  }));
  const onSolved = vi.fn();
  const { Riddle } = await import("./Riddle");
  const props = { r: { spotName: "湧き水", intro: "導入", question: "問い", hints: [], ...r }, role: "語り部", onSolved };
  render(<Riddle {...props} />);
  return onSolved;
}

describe("Riddle", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("登録した画像(u/…)は、APIから配られる画像として出す。外部の画像は、そのまま出す", async () => {
    await mount({ image: "u/0123456789abcdef", imageAlt: "古い写真" });
    expect(screen.getByAltText("古い写真")).toHaveAttribute("src", "http://api.test/img/0123456789abcdef");
  });

  it("ストリートビューは、地図の鍵が空なら、地図のリンクのボタンを出す。鍵があれば、埋め込む(#677)", async () => {
    await mount({ streetView: { lat: 35.6, lng: 139.6, key: "" } });
    const link = screen.getByRole("link", { name: "ストリートビューを開く" });
    expect(link).toHaveAttribute("href", "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=35.6,139.6");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(document.getElementById("streetview")).toBeNull();
  });

  it("地図の鍵があれば、ストリートビューを埋め込み、リンクは出さない(#677)", async () => {
    await mount({ streetView: { lat: 35.6, lng: 139.6, key: "k" } });
    expect(document.getElementById("streetview")).not.toBeNull();
    expect(screen.queryByRole("link", { name: "ストリートビューを開く" })).not.toBeInTheDocument();
  });

  it("誤答は、メッセージを出して先へ進めず、正解なら、先へ進める", async () => {
    const onSolved = await mount({}, { "POST /answer": { correct: false } });
    fireEvent.change(screen.getByPlaceholderText("答えを入力"), { target: { value: "x" } });
    fireEvent.click(screen.getByText("答える"));
    expect(await screen.findByText("違うようだ。もう一度。")).toBeInTheDocument();
    expect(onSolved).not.toHaveBeenCalled();
  });

  it("正解したら、入力を空にして、次へ知らせる", async () => {
    const onSolved = await mount({}, { "POST /answer": { correct: true, index: 1 } });
    fireEvent.change(screen.getByPlaceholderText("答えを入力"), { target: { value: "こたえ" } });
    fireEvent.click(screen.getByText("答える"));
    await waitFor(() => expect(onSolved).toHaveBeenCalledWith({ correct: true, index: 1 }));
    expect(screen.getByPlaceholderText("答えを入力")).toHaveValue("");
  });

  it("通信に失敗したら、サーバーのメッセージを出す", async () => {
    await mount({});
    fireEvent.click(screen.getByText("答える"));
    expect(await screen.findByText("失敗")).toBeInTheDocument();
  });

  it("ヒントを使い切ると、ヒントはここまでと出て、ほかの役の声が出る", async () => {
    await mount({ hints: ["ひとつめ"] }, { "POST /hint": { hints: ["ひとつめ"], more: false, others: [{ text: "声1" }, { text: "声2" }] } });
    fireEvent.click(screen.getByText("ヒントを見る"));
    expect(await screen.findByText("ヒントは、ここまで。")).toBeInTheDocument();
    expect(screen.getByText("もう一人の聴き手の声: 声1 ／ 声2")).toBeInTheDocument();
  });

  it("まだ続きがあるときは、ヒントの残りの案内を出さない", async () => {
    await mount({}, { "POST /hint": { hints: ["a"], more: true, others: [] } });
    fireEvent.click(screen.getByText("ヒントを見る"));
    expect(await screen.findByText("a")).toBeInTheDocument();
    expect(screen.queryByText("ヒントは、ここまで。")).toBeNull();
  });

  it("動作で進む出題で、文字の回答が無いときは、入力欄を出さない", async () => {
    await mount({ action: { type: "shake", count: 3 }, textAnswer: false });
    expect(screen.queryByPlaceholderText("答えを入力")).toBeNull();
    expect(screen.getByText("スマホを振ろう")).toBeInTheDocument();
  });

  it("協力の出題は、合言葉なしで、せーのの画面を出す", async () => {
    await mount({ action: { type: "shake", count: 3, players: 2, prompt: "せーの" }, textAnswer: false });
    expect(screen.getByText("せーの")).toBeInTheDocument();
    expect(screen.getByText(/せーの!/)).toBeInTheDocument();
  });

  it("音声認識に対応する端末では、声で答えられる。聞こえた文字を入れ、確認を促す", async () => {
    const instances: { onresult?: (e: unknown) => void; onerror?: () => void; onend?: () => void }[] = [];
    class Rec {
      lang = ""; interimResults = true; maxAlternatives = 0;
      onresult?: (e: unknown) => void; onerror?: () => void; onend?: () => void;
      start = vi.fn();
      constructor() { instances.push(this); }
    }
    vi.stubGlobal("webkitSpeechRecognition", Rec);
    await mount({});
    fireEvent.click(screen.getByText("🎤 声で答える"));
    expect(await screen.findByText("聞いています…")).toBeInTheDocument();
    instances[0].onresult!({ results: [[{ transcript: "せ、ん。 の かま" }]] });
    await waitFor(() => expect(screen.getByPlaceholderText("答えを入力")).toHaveValue("せんのかま"));
    expect(screen.getByText(/と聞こえた/)).toBeInTheDocument();
    instances[0].onerror!();
    expect(await screen.findByText("うまく聞き取れなかった。文字で入力してね。")).toBeInTheDocument();
    instances[0].onend!();
  });

  it("音声認識を始められないときは、文字での入力を案内する", async () => {
    class Rec { constructor() { throw new Error("x"); } }
    vi.stubGlobal("webkitSpeechRecognition", Rec);
    await mount({});
    fireEvent.click(screen.getByText("🎤 声で答える"));
    expect(await screen.findByText("この端末では、声での入力が使えない。文字で入力してね。")).toBeInTheDocument();
  });
});
