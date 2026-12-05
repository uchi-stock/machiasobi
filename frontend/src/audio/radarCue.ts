// レーダーの距離の変化から、鳴らす効果音を決める(#276)。
// 気配の段階(遠い→強い→すぐ近く)が上がった時に「ping」、スポットに着いた時に「reveal」を鳴らす
export type Cue = "radar-ping" | "reveal" | null;

export function tierOf(distance: number | null): number {
  if (distance === null) return 0;
  if (distance <= 0) return 4;
  if (distance <= 150) return 3;
  return distance <= 400 ? 2 : 1;
}

export function cueFor(prev: number | null, next: number | null): Cue {
  if (prev === null) return null; // 最初の観測では鳴らさない
  const a = tierOf(prev);
  const b = tierOf(next);
  if (b <= a) return null;
  return b === 4 ? "reveal" : "radar-ping";
}
