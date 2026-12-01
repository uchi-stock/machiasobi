// 画面の下に出す、バージョン情報。不具合の連絡のとき、どの版かを伝えられるようにする
export function formatBuildTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function AppVersionInfo({ version = __APP_VERSION__, buildTime = __APP_BUILD_TIME__, commit = __APP_COMMIT__ }: { version?: string; buildTime?: string; commit?: string }) {
  return (
    <p id="app-version" className="mute" style={{ textAlign: "center", marginTop: 24 }}>
      v{version}{commit ? ` (${commit})` : ""} / 更新日時: {formatBuildTime(buildTime)}
    </p>
  );
}
