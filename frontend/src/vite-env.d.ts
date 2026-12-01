/// <reference types="vite/client" />

// vite.config.tsのdefineで、ビルド時に埋め込む値
declare const __APP_VERSION__: string;
declare const __APP_BUILD_TIME__: string;
declare const __APP_COMMIT__: string;
