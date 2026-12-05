import { useEffect, useRef, useState } from "react";
import sceneJson from "../audio/yoki-detect.json";
import { playScene, type Scene } from "../audio/scene";
import { splitScene } from "../audio/split";
import { audioManager } from "../audio/tonePlayer";

const { auto, voice } = splitScene(sceneJson as unknown as Scene);

// 妖気探知の試作シーン(#276)。効果音・BGM・環境音は、画面が出たら自動で鳴らす。声の読み上げは、ボタンで鳴らす。離れたら止める
export function SceneButton() {
  const [reading, setReading] = useState(false);
  const stops = useRef<(() => void)[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    stops.current.push(playScene(auto, audioManager));
    return () => {
      if (timer.current) clearTimeout(timer.current);
      stops.current.forEach((s) => s());
      audioManager.stop();
    };
  }, []);

  const read = () => {
    if (reading) return;
    stops.current.push(playScene(voice, audioManager));
    setReading(true);
    timer.current = setTimeout(() => setReading(false), voice.durationMs);
  };
  return <button id="scene-voice" className="sub" disabled={reading} onClick={read}>{reading ? "読み上げ中…" : "読み上げを聞く"}</button>;
}
