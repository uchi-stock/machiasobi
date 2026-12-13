// LINE botの友だち追加リンク。botの友だち追加用ID(公開されるIDで、秘密ではない)から作る
export const BOT_BASIC_ID = "@264xiuhe";
export const BOT_URL = `https://line.me/R/ti/p/${encodeURIComponent(BOT_BASIC_ID)}`;

export function BotLink() {
  return (
    <p id="bot-link" className="mute" style={{ textAlign: "center", marginTop: 24 }}>
      <a href={BOT_URL} target="_blank" rel="noopener noreferrer">LINE botを友だちに追加する</a>
    </p>
  );
}
