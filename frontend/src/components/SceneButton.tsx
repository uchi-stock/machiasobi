import { useEffect, useRef, useState } from "react";
import sceneJson from "../audio/yoki-detect.json";
import { playScene, type Scene } from "../audio/scene";
import { bgmIdsOf, splitScene } from "../audio/split";
import { audioManager } from "../audio/tonePlayer";

const whole = sceneJson as unknown as Scene;
const { auto, voice, bgm } = splitScene(whole);
const BGM_IDS = bgmIdsOf(whole);
type Player = Parameters<typeof playScene>[1];

// シーンの音の範囲だけを止めるプレーヤー。idなしの停止でも、他の音(BGMと効果音)を止めない
function scopedPlayer(ids: string[] | null): Player {
  return {
    play: (kind, id) => audioManager.play(kind, id),
    stop: (id) => {
      if (id) audioManager.stop(id);
      else if (ids) ids.forEach((i) => audioManager.stop(i));
    },
  } as Player;
}

// 妖気探知の試作シーン(#276)。効果音・環境音は、画面が出たら自動で鳴らす。声の読み上げとBGMは、ボタンで鳴らす(BGMは、デフォルトでオフ。#381)。離れたら止める
export function SceneButton() {
  const [reading, setReading] = useState(false);
  const [bgmOn, setBgmOn] = useState(false);
  const stopBgm = useRef<(() => void) | null>(null);
  const stops = useRef<(() => void)[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    stops.current.push(playScene(auto, scopedPlayer(null)));
    return () => {
      stopBgm.current?.();
      if (timer.current) clearTimeout(timer.current);
      stops.current.forEach((s) => s());
      audioManager.stop();
    };
  }, []);

  const read = () => {
    if (reading) return;
    stops.current.push(playScene(voice, scopedPlayer(voice.steps.map((v) => v.id as string))));
    setReading(true);
    timer.current = setTimeout(() => setReading(false), voice.durationMs);
  };
  // BGM: ボタンを押した操作の中で、鳴らし始める(iPhoneのSafariの自動再生の制限のため)。前回の選択は、保存しない
  const toggleBgm = () => {
    if (bgmOn) {
      stopBgm.current?.();
      stopBgm.current = null;
      setBgmOn(false);
      return;
    }
    stopBgm.current = playScene(bgm, scopedPlayer(BGM_IDS));
    setBgmOn(true);
  };
  return (
    <>
      <button id="scene-bgm" className="sub" aria-pressed={bgmOn} onClick={toggleBgm}>{bgmOn ? "BGM: オン（止める）" : "BGM: オフ（流す）"}</button>
      <button id="scene-voice" className="sub" disabled={reading} onClick={read}>{reading ? "読み上げ中…" : "読み上げを聞く"}</button>
    </>
  );
}
