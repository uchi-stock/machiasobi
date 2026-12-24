// クリア後に、LINEの友だち・グループへ送る誘いのカード(Flex Message)。
// 答え・引換コード・個人情報は、入れない
import type { Json } from "./api";
import { withSrc } from "./source";
import { textOf } from "./texts";

export const SHARE_URL = "https://miniapp.line.me/2012900620-yzLWV6Jn";
// SNS(X・Instagram)の投稿に入れるURL。ランディング(画像つきのカードになる)。LINEのミニアプリの遊ぶ導線は、ランディングの「遊ぶ」から(#394)
export const LANDING_URL = "https://d5i46j27t5ydl.cloudfront.net/";
export const snsShareUrl = (src: string): string => withSrc(LANDING_URL, src);
// 共有に添える画像(Instagram用。縦長)。サイトに置いてある
export const SHARE_IMAGE_URL = "/img/share-instagram.png";
// 経路(src)を付けた共有のURL。どのリンクから来たかを数える(#413)
export const shareUrl = (src: string): string => withSrc(SHARE_URL, src);
// 公式のハッシュタグ(おらほ祭り)。共有の文面には、いつも入れる
export const OFFICIAL_HASHTAG = "#おらほ祭り";
// ハッシュタグが、すでに入っていなければ、足す(重複させない)
export const withOfficialHashtag = (tags: string[]): string[] => (tags.includes(OFFICIAL_HASHTAG) ? tags : [...tags, OFFICIAL_HASHTAG]);

// SNS(X・Instagram)の誘いの文面。ハッシュタグと、経路(src)を付けたランディングのURLは、いつも付ける(#413・#394)
export const inviteText = (state: Json | null, src: string): string => `${textOf(state, "shareText")} ${OFFICIAL_HASHTAG} ${snsShareUrl(src)}`;

export function buildShareMessage(url: string = shareUrl("line-invite"), state: Json | null = null) {
  if (!/^https:\/\//.test(url)) throw new Error("urlはhttpsのみ");
  return {
    type: "flex" as const,
    altText: textOf(state, "shareText"),
    contents: {
      type: "bubble",
      styles: { body: { backgroundColor: "#1a2231" }, footer: { backgroundColor: "#1a2231" } },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "md",
        contents: [
          { type: "text", text: textOf(state, "title"), weight: "bold", size: "lg", color: "#4fd1c5", wrap: true },
          { type: "text", text: textOf(state, "shareCardText"), size: "sm", color: "#e8ecf3", wrap: true },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [{ type: "button", style: "primary", color: "#4fd1c5", action: { type: "uri", label: textOf(state, "shareButton"), uri: url } }],
      },
    },
  };
}
