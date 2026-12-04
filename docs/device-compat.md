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
| 画面を消さない（Wake Lock） | 歩いている間 | 呼ばない（共通部品の模範実装） | `shared/hooks/useWakeLock.js` | dev-standards側 |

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
