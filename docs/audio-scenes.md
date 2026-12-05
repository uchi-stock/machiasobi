# 音響演出のシーン定義（試作）

構想と調査は、issue #276 を参照する。ここでは、実装済みの土台だけを書く。

## 構成

- `frontend/src/audio/scene.ts`: シーン定義を検証し、時刻どおりに再生する（`validateScene`・`playScene`）
- `frontend/src/audio/yoki-detect.json`: 試作の1シーン（妖気探知体験・60秒）
- `frontend/src/audio/tonePlayer.ts`: 素材が無い間の仮のplayer。効果音だけを、合成音で鳴らす
- 既存の`frontend/src/sfx.ts`が、iPhone向けの解錠・消音スイッチ対策を持つ。新しい音も、これを通す

## シーン定義

- `steps`の各要素は、`at`（開始からのミリ秒）・`kind`（bgm・se・voice・ambient・stop）・`id`（素材ID）
- `at`は昇順にする。範囲は、0から`durationMs`まで
- 不正な定義は、再生しない（`validateScene`が、誤りの一覧を返す）

## 実音源へ替えるとき

- `Player`を実装し、`playScene`へ渡す。シーン定義は、変えない
- 素材のID・用途・生成プロンプト・モデル・生成日・商用条件は、素材一覧（`audio-manifest.json`、未作成）へ記録する
- iPhone（Safari・LINE内）での実機確認は、[`device-compat.md`](device-compat.md)の手順に足す
