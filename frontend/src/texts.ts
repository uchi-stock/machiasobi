// 画面の文言。運営が設定した文言があればそれを、無ければ標準の文言を使う。区分(おとな・こども)ごとの差し替えは、サーバーが重ねて返す
import type { Json } from "./api";

// 標準の文言。contract/texts.json・backend/src/views.js・site/staff.html と同じ値にする(テストで確かめる)。改行は、手順・段落の区切り(#600)
export const DEFAULT_TEXTS = {
  title: "仙川 千の釜の謎",
  intro: "湧き水「千の釜」が弱まり、街の記憶が薄れていく。記憶の聴き手として、気配をたどって歩こう。",
  guideTitle: "気配の聞き方",
  guideSteps: "役を選び、記憶の聴き手になる。\n気配の濃いほうへ、歩く。地図は、ない。\n着いたら、立ち止まって、謎を解く。\n記憶が集まったら、「千の釜」へ。",
  groupTitle: "あなたは？",
  groupMessage: "こどもは、仲間と力を合わせる謎が出る。おとなは、ひとりで解く。年齢は、聞かない。",
  familyNote: "",
  roleTitle: "1. 役を選ぶ",
  permTitle: "気配を感じ取る力を貸して",
  permMessage: "センの気配をたどるには、あなたの今いる場所が必要。",
  permNote: "位置は、その場で距離を測るだけに使う。保存しない。画面を開いている間だけ使う。\n端末の許可の確認が出たら、「許可」を選んで。",
  shareText: "仙川「千の釜の謎」へ、いっしょに行かない？",
  shareCardText: "街を歩いて、薄れていく記憶をたどる謎解き。いっしょに、気配をたどらない？",
  shareButton: "気配をたどる",
  finalTitle: "最後の合言葉",
  finalQuestion: "この街の名前は何から生まれた？",
  doneTitle: "千の釜に水が戻った",
  doneMessage: "仙川の記憶が、小瓶いっぱいに溜まった。窓口でこの画面を見せて、証を受け取ろう。",
};
export type TextKey = keyof typeof DEFAULT_TEXTS;

export const textOf = (state: Json | null, key: TextKey): string => state?.texts?.[key] ?? DEFAULT_TEXTS[key];
// 1行に1つずつ入れる文言(手順・注意書き)。空の行は、除く
export const linesOf = (state: Json | null, key: TextKey): string[] => textOf(state, key).split("\n").map((x) => x.trim()).filter(Boolean);
