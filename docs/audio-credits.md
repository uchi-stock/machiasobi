# 音響素材の出典

音響演出（#276）で使う素材の、入手元・ライセンス・生成方法を記録する。素材を足すときは、本書へ必ず追記する。仕組みは、[audio-scenes.md](audio-scenes.md)を参照する。

## ボイス

- 対象: `narration-intro`・`character-discovery`・`narration-outro`
- 生成方法: MeloTTS-Japanese（MIT License）。台詞は、`scripts/voices.json`が正本
- 生成日: 2026-12-05。GitHub Actionsの一時workflowで生成し、mp3（96kbps）を`frontend/public/audio/voices/`へ置いた
- 再生成するときは、同じ手順の一時workflowを作る。台詞を直した場合は、`scripts/voices.json`も更新する

## 効果音

- `radar-ping`・`reveal`: コードで合成する（素材ファイルなし）。`frontend/src/audio/tonePlayer.ts`

## BGM・環境音

- 未導入。入手元は、利用条件を確認してから決め、ここへ記録する
