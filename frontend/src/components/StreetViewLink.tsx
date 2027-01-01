import { mapsLinkOf } from "../streetview";

// 地図の鍵が無いとき、または埋め込みが読めないときの代わり。Googleマップを開いて、参加者が自分で調べる(#677)
export function StreetViewLink({ lat, lng }: { lat: number; lng: number }) {
  return (
    <div id="streetview-link">
      <a id="sv-open" className="btn-link" href={mapsLinkOf(lat, lng)} target="_blank" rel="noopener noreferrer">ストリートビューを開く</a>
      <p className="mute">開いたら、Googleマップの画面で、昔の写真に切り替えられるときは、切り替えて、探してください</p>
    </div>
  );
}
