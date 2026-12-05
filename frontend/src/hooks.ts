import { useCallback, useEffect, useRef, useState } from "react";
import { API, lsGet, lsSet } from "./api";
import { reportError } from "./report";
import { allowLiffInit } from "./liffGuard";

const GEO_OK = "machiasobi-geo-ok"; // 一度でも位置を取得できたら、覚えておく(Permissions APIが無い環境のため)
export type Pos = { lat: number; lng: number; accuracy: number };
export type Denied = { title: string; msg: string } | null;

const DENY_PERM = { title: "位置情報が許可されていない", msg: "気配をたどるには、位置情報の許可が必要。端末の設定で、許可してから、もう一度試してみて。" };

// 位置情報の許可と取得。許可ダイアログの前に、物語の言葉で理由を説明する。すでに許可済みなら、説明を省く
export function useGeo(active: boolean, onPos: (p: Pos) => void) {
  const [permOk, setPermOk] = useState(false);
  const [denied, setDenied] = useState<Denied>(null);
  const fake = useRef(false);
  const watchId = useRef<number | null>(null);
  const onPosRef = useRef(onPos);
  onPosRef.current = onPos;

  const startGps = useCallback(() => {
    if (!("geolocation" in navigator)) {
      reportError("unsupported", "geolocation 非対応", "gps");
      setPermOk(false);
      setDenied({ title: "位置情報が使えない", msg: "この端末・ブラウザでは、位置情報が使えない。別のブラウザ(SafariやChrome)で開き直してみて。" });
      return;
    }
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        lsSet(GEO_OK, "1");
        setPermOk(true);
        setDenied(null);
        if (!fake.current) onPosRef.current({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy });
      },
      (e) => {
        if (fake.current) return;
        setPermOk(false);
        if (e.code === 1) setDenied(DENY_PERM);
        else if (e.code === 2) setDenied({ title: "位置が分からない", msg: "いまは位置を取得できない。空の開けた所へ移動して、もう一度試してみて。" });
        else setDenied({ title: "位置の取得に時間がかかっている", msg: "電波のよい所で、もう一度試してみて。" });
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 },
    );
  }, []);

  const ensurePerm = useCallback(async () => {
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const r = await navigator.permissions.query({ name: "geolocation" });
        if (r.state === "granted") { setPermOk(true); setDenied(null); startGps(); return; }
        if (r.state === "denied") { setDenied(DENY_PERM); return; }
        startGps(); // 未承諾: ボタンは出さず、そのまま取得を始める(端末の許可ダイアログが出る)
        return;
      }
    } catch {
      /* Permissions APIが使えない環境(iPhoneの一部等)。次の判定へ */
    }
    // 承諾済みの記録があれば、説明とボタンを出さずに、そのまま始める
    if (lsGet(GEO_OK) === "1") { setPermOk(true); setDenied(null); }
    startGps();
  }, [startGps]);

  useEffect(() => {
    if (active) void ensurePerm();
  }, [active, ensurePerm]);
  useEffect(() => () => { if (watchId.current !== null) navigator.geolocation?.clearWatch(watchId.current); }, []);

  return {
    permOk,
    denied,
    startGps,
    retry: () => { setDenied(null); startGps(); },
    useFake: () => { fake.current = true; setPermOk(true); setDenied(null); },
    useReal: () => { fake.current = false; startGps(); },
  };
}

// LINEログイン(LIFF)。ログインできなくても、謎解きは続けられる
// LINEミニアプリのLIFF ID(公開されるIDで、秘密ではない)。エンドポイントは /next/ に登録する
const LIFF_ID = "2012900620-yzLWV6Jn";
type Liff = {
  init: (o: { liffId: string }) => Promise<void>;
  isLoggedIn: () => boolean;
  getProfile: () => Promise<{ displayName?: string; pictureUrl?: string }>;
  getAccessToken: () => string;
  login: () => void;
  isApiAvailable?: (name: string) => boolean;
  shareTargetPicker?: (messages: unknown[]) => Promise<unknown>;
};
export function useLiff() {
  const [profile, setProfile] = useState<{ displayName?: string; pictureUrl?: string } | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [staff, setStaff] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const liffRef = useRef<Liff | null>(null);
  useEffect(() => {
    // 再読み込みが暴走しているときは、LIFFを使わない(ログインなしで遊べる)。二重の読み込みも避ける
    if (!allowLiffInit() || document.getElementById("liff-sdk")) return;
    const sc = document.createElement("script");
    sc.id = "liff-sdk";
    sc.src = "https://static.line-scdn.net/liff/edge/2/sdk.js";
    sc.onload = async () => {
      try {
        const liff = (window as unknown as { liff: Liff }).liff;
        liffRef.current = liff;
        await liff.init({ liffId: LIFF_ID });
        if (liff.isLoggedIn()) {
          // 共有は、対応する環境だけで出す(非対応でも、例外は出さない)
          try { setCanShare(Boolean(liff.isApiAvailable?.("shareTargetPicker"))); } catch { /* 共有が出ないだけ */ }
          setProfile(await liff.getProfile());
          try {
            // スタッフ(LINEのスタッフ名簿にいる人)にだけ、運営メニューへのリンクを出す
            const res = await fetch(API + "/staff/me", { headers: { "X-Line-Access-Token": liff.getAccessToken() } });
            if (res.ok && (await res.json()).staff) setStaff(true);
          } catch { /* 運営メニューが出ないだけ */ }
        } else setNeedLogin(true);
      } catch { /* ログインできなくても、謎解きは続けられる */ }
    };
    document.head.appendChild(sc);
  }, []);
  // 友だち・グループへ送る。送らずに閉じたときは、何も起きない
  const share = async (messages: unknown[]) => {
    try { await liffRef.current?.shareTargetPicker?.(messages); } catch { /* 共有できなくても、遊びは続けられる */ }
  };
  return { profile, needLogin, staff, canShare, share, login: () => liffRef.current?.login() };
}

// 運営が承認した記憶だけが、表示される。無ければ、何も出さない
export function useMemories() {
  const [memories, setMemories] = useState<{ text: string }[]>([]);
  useEffect(() => {
    if (!API) return;
    fetch(API + "/memories").then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.memories) setMemories(d.memories); }).catch(() => {});
  }, []);
  return memories;
}

// 店先のQR(?shop=店のid)から開いたとき、店主の一言を出す。同じ画面の再読み込みでは、数え直さない
export function useShop() {
  const [shop, setShop] = useState<{ name: string; line: string } | null>(null);
  useEffect(() => {
    (async () => {
      try {
        const id = new URLSearchParams(location.search).get("shop");
        if (!id || !API || !/^[a-z0-9-]{1,30}$/.test(id)) return;
        const KEY = "machiasobi-shop-" + id;
        let cached: string | null = null;
        try { cached = sessionStorage.getItem(KEY); } catch { /* 無くても動く */ }
        let data = cached ? JSON.parse(cached) : null;
        if (!data) {
          const res = await fetch(API + "/shop/" + id);
          if (!res.ok) return;
          data = await res.json();
          try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch { /* 無くても動く */ }
        }
        setShop(data);
      } catch { /* 店主の一言が出ないだけ */ }
    })();
  }, []);
  return shop;
}

// 声で答える(ブラウザの音声認識)。対応していない環境では、ボタンを出さない
type RecCtor = new () => {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null; start: () => void;
};
export function getSpeechRec(): RecCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
