// APIのURL。config.js(公開時に、デプロイが書く)が、window.APP_CONFIGに入れる
declare global {
  interface Window {
    APP_CONFIG?: { apiUrl?: string };
  }
}

export const API: string = window.APP_CONFIG?.apiUrl ?? "";
