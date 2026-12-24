// 画面の固定の文言の差し替え（#600）。未設定なら、いまの文言のまま。設定すれば、その文言が画面に出る
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import contract from "../../contract/texts.json";
import { Guide } from "./components/Guide";
import { GroupCard, Header, PermCard, RoleCard } from "./screens";
import { buildShareMessage, inviteText } from "./share";
import { DEFAULT_TEXTS, textOf, type TextKey } from "./texts";

const header = { profile: null, needLogin: false, staff: false, login: () => {}, intro: "導入文" };
const noop = () => {};

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("文言が未設定のとき、いまの文言のまま", () => {
  it("標準の文言は、サーバーとの約束（contract/texts.json）と一致する", () => {
    expect(DEFAULT_TEXTS).toEqual(contract.defaults);
    for (const k of Object.keys(contract.defaults) as TextKey[]) expect(textOf(null, k)).toBe(contract.defaults[k]);
  });

  it("タイトル・遊び方", () => {
    render(<><Header {...header} /><Guide /></>);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("仙川 千の釜の謎");
    expect(screen.getByText("気配の聞き方")).toBeInTheDocument();
    expect(Array.from(document.querySelectorAll("#guide li")).map((x) => x.textContent)).toEqual([
      "役を選び、記憶の聴き手になる。", "気配の濃いほうへ、歩く。地図は、ない。", "着いたら、立ち止まって、謎を解く。", "記憶が集まったら、「千の釜」へ。",
    ]);
  });

  it("選択画面: 親子の案内は、出さない", () => {
    render(<><GroupCard onPick={noop} /><RoleCard roles={["A役"]} onPick={noop} /></>);
    expect(screen.getByText("あなたは？")).toBeInTheDocument();
    expect(screen.getByText("こどもは、仲間と力を合わせる謎が出る。おとなは、ひとりで解く。年齢は、聞かない。")).toBeInTheDocument();
    expect(document.getElementById("family-note")).toBeNull();
    expect(screen.getByText("1. 役を選ぶ")).toBeInTheDocument();
  });

  it("位置の許可の説明", () => {
    render(<PermCard />);
    expect(screen.getByRole("heading").textContent).toBe("気配を感じ取る力を貸して");
    expect(Array.from(document.querySelectorAll("#s-perm p")).map((x) => x.textContent)).toEqual([
      "センの気配をたどるには、あなたの今いる場所が必要。",
      "位置は、その場で距離を測るだけに使う。保存しない。画面を開いている間だけ使う。",
      "端末の許可の確認が出たら、「許可」を選んで。",
    ]);
  });

  it("共有の文面", () => {
    expect(inviteText(null, "x-share")).toMatch(/^仙川「千の釜の謎」へ、いっしょに行かない？ #おらほ祭り https:\/\//);
    const m = buildShareMessage();
    expect(m.altText).toBe("仙川「千の釜の謎」へ、いっしょに行かない？");
    expect(m.contents.body.contents.map((x) => x.text)).toEqual(["仙川 千の釜の謎", "街を歩いて、薄れていく記憶をたどる謎解き。いっしょに、気配をたどらない？"]);
    expect(m.contents.footer.contents[0].action.label).toBe("気配をたどる");
  });
});

describe("文言を設定したとき、画面に反映する", () => {
  const texts = {
    title: "新しい題", guideTitle: "新しい遊び方", guideSteps: "ひとつめ\n\n ふたつめ ", groupTitle: "どちら？", groupMessage: "新しい説明", familyNote: "親子で1台なら、こども",
    roleTitle: "新しい役の見出し", permTitle: "新しい許可", permMessage: "新しい理由", permNote: "注意1\n注意2", shareText: "新しい誘い", shareCardText: "新しいカード", shareButton: "新しいボタン",
  };
  const state = { texts };

  it("タイトル・遊び方・選択画面・位置の許可", () => {
    render(<><Header {...header} state={state} /><Guide state={state} /><GroupCard state={state} onPick={noop} /><RoleCard state={state} roles={["A役"]} onPick={noop} /><PermCard state={state} /></>);
    for (const k of ["title", "guideTitle", "groupTitle", "groupMessage", "familyNote", "roleTitle", "permTitle", "permMessage"] as const) expect(screen.getByText(texts[k])).toBeInTheDocument();
    expect(Array.from(document.querySelectorAll("#guide li")).map((x) => x.textContent)).toEqual(["ひとつめ", "ふたつめ"]); // 空の行は、手順にしない
    expect(screen.getByText("注意1")).toBeInTheDocument();
    expect(screen.getByText("注意2")).toBeInTheDocument();
  });

  it("共有の文面。公式のハッシュタグとURLは、いつも付く", () => {
    expect(inviteText(state, "x-share")).toMatch(/^新しい誘い #おらほ祭り https:\/\/.*src=x-share/);
    const m = buildShareMessage(undefined, state);
    expect(m.altText).toBe("新しい誘い");
    expect(m.contents.body.contents.map((x) => x.text)).toEqual(["新しい題", "新しいカード"]);
    expect(m.contents.footer.contents[0].action.label).toBe("新しいボタン");
  });
});
