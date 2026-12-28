// 流入経路(src)。どのリンク・QRから来たかを、経路別に数える(設計: docs/measurement/traffic-source-design.md、Issue #413)
// 個人を特定する値は、扱わない。経路は、場所と手段を表すIDだけにする
import { lsGet, lsSet } from "./api";

const SRC_RE = /^[a-z0-9-]{1,30}$/;
const KEY = "machiasobi-src";
const ok = (v: string | null): v is string => v !== null && SRC_RE.test(v);

// ?src=経路。なければ、店先のQR(?shop=店のID)を、qr-<店のID>とみなす
function fromQuery(q: URLSearchParams): string | null {
  const src = q.get("src");
  if (ok(src)) return src;
  const shop = q.get("shop");
  return shop && ok(`qr-${shop}`) ? `qr-${shop}` : null;
}

// URLから読む。LINEのミニアプリでは、liff.state(「?src=…」の形)の中に入ることもある
export function readSource(search: string = typeof location === "undefined" ? "" : location.search): string | null {
  const q = new URLSearchParams(search);
  const direct = fromQuery(q);
  if (direct) return direct;
  const state = q.get("liff.state");
  const i = state ? state.indexOf("?") : -1;
  return state && i >= 0 ? fromQuery(new URLSearchParams(state.slice(i + 1))) : null;
}

// 初回接触: 最初に見た経路を残し、あとから上書きしない。経路がなければnull(サーバーで direct になる)
export function currentSource(): string | null {
  const saved = lsGet(KEY);
  if (ok(saved)) return saved;
  const found = readSource();
  if (found) lsSet(KEY, found);
  return found;
}

// URLに経路を足す。すでにsrcがあれば、そのまま。URLとして読めないものは、変えない
export function withSrc(url: string, src: string): string {
  try {
    const u = new URL(url);
    if (!u.searchParams.has("src")) u.searchParams.set("src", src);
    return u.toString();
  } catch {
    return url;
  }
}
