import { useEffect, useRef, useState } from "react";
import sceneJson from "../audio/yoki-detect.json";
import { playScene, validateScene, type Scene } from "../audio/scene";

const scene = sceneJson as unknown as Scene;
import { audioManager } from "../audio/tonePlayer";

// 妖気探知の試作シーン(約60秒)を、タップで再生・停止する(#276)。画面を離れたら止める
export function SceneButton() {
  const [on, setOn] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    stopRef.current?.();
    stopRef.current = null;
    audioManager.stop();
    setOn(false);
  };
  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    stopRef.current?.();
    audioManager.stop();
  }, []);
  const toggle = () => {
    if (on) return stop();
    if (validateScene(scene).length > 0) return;
    stopRef.current = playScene(scene, audioManager);
    setOn(true);
    timerRef.current = setTimeout(() => setOn(false), scene.durationMs);
  };
  return <button id="scene-toggle" className="sub" onClick={toggle}>{on ? "音を止める" : "妖気の音を聞く(試作)"}</button>;
}
