# 音響演出のシーン定義（試作）

構想と調査は、issue #276 を参照する。ここでは、実装済みの土台だけを書く。

## 構成

- `frontend/src/audio/scene.ts`: シーン定義を検証し、時刻どおりに再生する（`validateScene`・`playScene`）
- `frontend/src/audio/yoki-detect.json`: 試作の1シーン（妖気探知体験・60秒）
- `frontend/src/audio/manager.ts`: 音源ファイル（BGM・環境音・ボイス）と合成音の効果音を鳴らす。ボイス中は、BGM・環境音の音量を下げる（ダッキング）。ミュート・全体の音量にも対応
- `frontend/src/audio/split.ts`: シーンを、自動で鳴らす部分（効果音・BGM・環境音）と、ボタンで鳴らす部分（声の読み上げ）に分ける。画面（`SceneButton`）は、前者を画面が出たときに自動で、後者を「読み上げを聞く」ボタンで鳴らす
- `frontend/src/audio/manifest.json`: 素材一覧（ID・種類・ファイルのURL・音量・ループ）。`file`が無い効果音は、合成音で鳴らす
- `frontend/src/audio/tonePlayer.ts`: 合成音の効果音と、画面から使う`audioManager`
- 既存の`frontend/src/sfx.ts`が、iPhone向けの解錠・消音スイッチ対策を持つ。新しい音も、これを通す

## シーン定義

- `steps`の各要素は、`at`（開始からのミリ秒）・`kind`（bgm・se・voice・ambient・stop）・`id`（素材ID）
- `at`は昇順にする。範囲は、0から`durationMs`まで
- 不正な定義は、再生しない（`validateScene`が、誤りの一覧を返す）

## 実音源へ替えるとき

- `manifest.json`へ、素材のID・種類・`file`を足す。シーン定義は、変えない
- 素材ごとの入手元・ライセンス・入手日（または、生成方法）は、[audio-credits.md](audio-credits.md)へ記録する
- 使う場面では、`playScene(scene, audioManager)`を呼ぶ
- iPhone（Safari・LINE内）での実機確認は、[`device-compat.md`](../design/device-compat.md)の手順に足す
