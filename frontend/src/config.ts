// APIのURL。config.js(公開時に、デプロイが書く)が、window.APP_CONFIGに入れる
declare global {
  interface Window {
    APP_CONFIG?: { apiUrl?: string };
  }
}

// 呼び出し側は API + "/state" のようにパスを足すため、末尾のスラッシュと
// 前後の空白はここで落とす（残ると "//state" になり、経路が変わってしまう）
function normalizeApiUrl(value: string | undefined): string {
  let url = (value ?? "").trim();
  while (url.endsWith("/")) url = url.slice(0, -1);
  return url;
}

export const API: string = normalizeApiUrl(window.APP_CONFIG?.apiUrl);
