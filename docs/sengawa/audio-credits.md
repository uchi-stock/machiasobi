# 音響素材の出典

音響演出（#276）で使う素材の、入手元・ライセンス・生成方法を記録する。素材を足すときは、本書へ必ず追記する。仕組みは、[audio-scenes.md](audio-scenes.md)を参照する。

## ボイス

- 対象: `narration-intro`・`character-discovery`・`narration-outro`
- 生成方法: MeloTTS-Japanese（MIT License）。台詞は、`scripts/voices.json`が正本
- 生成日: 2026-12-05。GitHub Actionsの一時workflowで生成し、mp3（96kbps）を`frontend/public/audio/voices/`へ置いた
- 再生成するときは、同じ手順の一時workflowを作る。台詞を直した場合は、`scripts/voices.json`も更新する

## 効果音

- `radar-ping`・`reveal`: コードで合成する（素材ファイルなし）。`frontend/src/audio/tonePlayer.ts`
- 正解したときの音（`correct`）: OpenGameArtのCC0。商用利用でき、表記は不要。入手日は2026-12-05
  - 作品名と作者: Pleasing Bell Sound Effect（Spring Spring）。[元のページ](https://opengameart.org/content/pleasing-bell-sound-effect)
  - 元の音源から先頭4秒を切り出し、mp3（96kbps）にした
  - 置き場所: `frontend/public/audio/se/correct.mp3`。鳴らす処理は、`frontend/src/sfx.ts`の`correctSfx`

## BGM・環境音

すべて、OpenGameArtのCC0（パブリックドメイン相当）。商用利用でき、表記は不要。入手日は2026-12-05。取得時に、各ページでCC0の表示を確認した。元の音源から、先頭90秒を切り出し、終わりの5秒を徐々に小さくして、mp3（96kbps）にした。

| ID | 作品名 | 作者 | 元のページ |
|---|---|---|---|
| `wind`（環境音） | Loopable Dungeon Ambience | JaggedStone | [opengameart.org](https://opengameart.org/content/loopable-dungeon-ambience) |
| `uneasy`（BGM） | Horror Loop | TinyWorlds | [opengameart.org](https://opengameart.org/content/horror-loop) |
| `adventure`（BGM） | Treasure Hunter | TAD | [opengameart.org](https://opengameart.org/content/treasure-hunter) |

### Katabasis II（Scott Buckley）

`katabasis`（BGM）は、Scott Buckley作「Katabasis II」。曲のページは[scottbuckley.com.au](https://www.scottbuckley.com.au/library/katabasis-ii/)である。ファイルは、ユーザーが曲のページから入手して提供した（2026-12-05）。全編（約6分51秒）を、mp3（96kbps）へ変換した。

Scott Buckleyの曲は、通常CC BY 4.0で、クレジット表記が必要である。ただし、この曲のライセンス表示は、サンドボックスから確認できなかった。表記は、曲のページの指定に従うこと。確認できるまで、次の表記をアプリ内の権利表記へ載せる。

> "Katabasis II" by Scott Buckley – www.scottbuckley.com.au

置き場所は、`frontend/public/audio/bgm/`。
