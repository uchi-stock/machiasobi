# 端末・環境による差と、非対応時の動作

検証端末は、iPhone（iOS Safari・LINE内ブラウザ）である。端末・ブラウザで使えるAPIは違う。非対応でも、例外を出さず、代わりの手段で遊べることを方針とする（Issue #26）。

## 差が出る機能の一覧

| 機能 | 使う場面 | 非対応・不許可のとき | 実装 | テスト |
|---|---|---|---|---|
| 位置情報 | スポットに着いたかの判定 | 案内を出す。「位置情報が使えない」「許可されていない」で、設定の手順を示す。やり直せる | `hooks.ts`（`useGeo`） | `hooks.test.tsx` |
| 動きセンサー | スマホを振る場面 | 振る代わりに、タップで進める。iPhoneは、許可の確認が要る（許可されなくても、タップで進める） | `motion.ts` | `motion.test.ts` |
| 振動（Vibration API） | 振る・クリアの手応え | 呼ばない。iPhoneのSafariは、非対応 | `sfx.ts`（`vibrate`） | `sfx.test.ts` |
| 音（Web Audio・音声要素） | 効果音 | 鳴らないだけで、進行は止まらない。iPhoneは、画面の最初の操作で解錠する | `sfx.ts` | `sfx.test.ts` |
| 音声認識 | 声で答える | ボタンを出さない。文字で答えられる | `hooks.ts`（`getSpeechRec`） | `hooks.test.tsx` |
| 保存領域（localStorage） | 許可済みの記録・端末トークン・通知の連携の表示 | 保存できなくても、表示は崩れない。端末トークンが保存できないと、再開はできない | `api.ts`・`LineNotify.tsx` | `api.test.ts`・`LineNotify.test.tsx` |
| 画面を見ているか（visibilityState） | 進行の通知の確認 | 見えていない間は、確認しない | `feed.ts` | `feed.test.tsx` |
| 方位センサー（DeviceOrientation） | レーダーの向きを、端末の向きに合わせる | 北が上のまま。iPhoneは、最初の操作で許可を求める。拒否・非対応でも、遊べる | `heading.ts` | `heading.test.ts` |
| 共有メニュー（Web Share・画像つき） | Instagramへ、画像つきで共有する（Issue #394） | ボタンを出さない。画像の保存と、文面のコピーで代える | `components/ShareLinks.tsx` | `components/ShareLinks.test.tsx` |
| クリップボード | シェアする文面のコピー | コピーのボタンを出さない。文面は、画面から手で写せる | `components/PreMode.tsx`・`components/ShareLinks.tsx` | 各テスト |
| 画像の選択 | Instagramのスクリーンショットの提出（Issue #363） | 提出できない。Xの投稿URLの提出は、使える | `components/PreMode.tsx` | `components/PreMode.test.tsx` |
| 外部スクリプトの読み込み | ストリートビューの表示（Issue #291） | 読み込めない旨を出す。地図の鍵が未設定なら、使わない | `streetview.ts` | `streetview.test.ts` |

## 方針

- 新しいAPIを使うときは、`typeof`や`in`で有無を確かめる。非対応でも例外を出さない
- 非対応の端末の件数は、`reportError("unsupported", …)`で把握する（個人は特定しない）
- 実機での通し確認（iPhone・Android、Safari・LINE内ブラウザ・外部ブラウザ）は、Issue #26で行う

## 実機で確認する項目

スマホだけで、次の順に確認する。

1. LINEのミニアプリで、始めから終わりまで遊ぶ
2. 位置情報の許可を、拒否してから、設定で許可し直す
3. 振る場面で、センサーの許可を拒否しても、タップで進めること
4. 音を鳴らす場面で、効果音が出ること（消音スイッチの影響も見る）
5. レーダーで、端末の向きに合わせて、気配の方向が回ること（iPhoneは、最初に画面へ触れたときの許可を、許可と拒否の両方で。拒否・非対応のときは、北が上のままであること）
6. プレ参加で、Xの投稿URLの提出と、Instagramのスクリーンショットの提出（写真の選択・撮影のどちらでも）ができること。LINE内ブラウザでも、画像を選べること
7. 共有で、Xの投稿画面が開くことと、Instagram向けの画像の保存・共有メニュー（出る端末と出ない端末の両方）で進めること
8. ランディングから「遊ぶ」で、プレイ画面へ移ること。経路つきのリンク（`src`）で開いても、同じであること
