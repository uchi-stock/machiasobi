import { useEffect, useRef, useState } from "react";
import { labelOf, loadMaps, timelineOf, type Shot } from "../streetview";
import { StreetViewLink } from "./StreetViewLink";

// 出題の場所を、ストリートビューで見せる。「前の撮影を見る」で、過去の画像へさかのぼる(#291)
/* eslint-disable @typescript-eslint/no-explicit-any */
export function StreetViewPast({ lat, lng, apiKey }: { lat: number; lng: number; apiKey: string }) {
  const box = useRef<HTMLDivElement>(null);
  const pano = useRef<any>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [at, setAt] = useState(-1);
  const [err, setErr] = useState("");
  const [failed, setFailed] = useState(false); // 読み込みの失敗・鍵の誤りは、リンクに切り替える(#677)

  useEffect(() => {
    let alive = true;
    (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => alive && setFailed(true);
    loadMaps(apiKey).then(() => {
      if (!alive || !box.current) return;
      const g = (window as any).google.maps;
      new g.StreetViewService().getPanorama({ location: { lat, lng }, radius: 50, source: "outdoor" }, (data: any, status: string) => {
        if (!alive || !box.current) return;
        if (status !== "OK") return setErr("この場所には、ストリートビューがありません");
        const list = timelineOf(data.time);
        setShots(list);
        setAt(list.length - 1);
        pano.current = new g.StreetViewPanorama(box.current, { pano: data.location.pano, addressControl: false, fullscreenControl: false });
      });
    }).catch(() => alive && setFailed(true));
    return () => { alive = false; delete (window as unknown as { gm_authFailure?: () => void }).gm_authFailure; };
  }, [lat, lng, apiKey]);

  function go(i: number) {
    if (!shots[i] || !pano.current) return;
    pano.current.setPano(shots[i].pano);
    setAt(i);
  }

  if (failed) return <StreetViewLink lat={lat} lng={lng} />;
  return (
    <div id="streetview">
      <div ref={box} style={{ width: "100%", height: 260, borderRadius: 10, background: "#222" }} />
      {err && <p className="msg ng">{err}</p>}
      {shots.length > 1 && (
        <p className="mute">
          <button id="sv-older" className="sub" disabled={at <= 0} onClick={() => go(at - 1)}>前の撮影を見る</button>{" "}
          <button id="sv-newer" className="sub" disabled={at >= shots.length - 1} onClick={() => go(at + 1)}>新しい撮影へ</button>{" "}
          <span id="sv-label">{labelOf(shots[at])}</span>
        </p>
      )}
    </div>
  );
}
