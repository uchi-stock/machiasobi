// クリア後に、LINEの友だち・グループへ送る誘いのカード(Flex Message)。
// 答え・引換コード・個人情報は、入れない
import { withSrc } from "./source";

export const SHARE_URL = "https://miniapp.line.me/2012900620-yzLWV6Jn";
// 経路(src)を付けた共有のURL。どのリンクから来たかを数える(#413)
export const shareUrl = (src: string): string => withSrc(SHARE_URL, src);
// 公式のハッシュタグ(おらほ祭り)。共有の文面には、いつも入れる
export const OFFICIAL_HASHTAG = "#おらほ祭り";
// ハッシュタグが、すでに入っていなければ、足す(重複させない)
export const withOfficialHashtag = (tags: string[]): string[] => (tags.includes(OFFICIAL_HASHTAG) ? tags : [...tags, OFFICIAL_HASHTAG]);

export function buildShareMessage(url: string = shareUrl("line-invite")) {
  if (!/^https:\/\//.test(url)) throw new Error("urlはhttpsのみ");
  return {
    type: "flex" as const,
    altText: "仙川「千の釜の謎」へ、いっしょに行かない？",
    contents: {
      type: "bubble",
      styles: { body: { backgroundColor: "#1a2231" }, footer: { backgroundColor: "#1a2231" } },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "md",
        contents: [
          { type: "text", text: "仙川 千の釜の謎", weight: "bold", size: "lg", color: "#4fd1c5", wrap: true },
          { type: "text", text: "街を歩いて、薄れていく記憶をたどる謎解き。いっしょに、気配をたどらない？", size: "sm", color: "#e8ecf3", wrap: true },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [{ type: "button", style: "primary", color: "#4fd1c5", action: { type: "uri", label: "気配をたどる", uri: url } }],
      },
    },
  };
}
