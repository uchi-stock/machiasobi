# [1.33.0](https://github.com/uchi-stock/machiasobi/compare/v1.32.0...v1.33.0) (2027-01-01)


### Features

* **frontend:** 地図の鍵が空のとき、ストリートビューを地図のリンクで見せる ([#701](https://github.com/uchi-stock/machiasobi/issues/701)) ([fe78776](https://github.com/uchi-stock/machiasobi/commit/fe7877694e07e6b9a2fe015c46060e1b519c2411)), closes [#677](https://github.com/uchi-stock/machiasobi/issues/677)

# [1.32.0](https://github.com/uchi-stock/machiasobi/compare/v1.31.2...v1.32.0) (2027-01-01)


### Features

* **backend:** 進行通知（LINE）の上限を、1人1日5通へ下げる ([#696](https://github.com/uchi-stock/machiasobi/issues/696)) ([1bccdf2](https://github.com/uchi-stock/machiasobi/commit/1bccdf2635c69aa5b36fa67bf84be34a7daf7170)), closes [#675](https://github.com/uchi-stock/machiasobi/issues/675)

## [1.31.2](https://github.com/uchi-stock/machiasobi/compare/v1.31.1...v1.31.2) (2026-12-29)


### Bug Fixes

* **deploy:** bundle the staff fonts with a script that handles [@fontsource](https://github.com/fontsource) v6 ([#667](https://github.com/uchi-stock/machiasobi/issues/667)) ([8ee6691](https://github.com/uchi-stock/machiasobi/commit/8ee6691e202c546be38658049ededa5fceb0fce7)), closes [#660](https://github.com/uchi-stock/machiasobi/issues/660)

## [1.31.1](https://github.com/uchi-stock/machiasobi/compare/v1.31.0...v1.31.1) (2026-12-29)


### Bug Fixes

* **deps:** update dependency @fontsource/m-plus-rounded-1c to v6 ([53c0eda](https://github.com/uchi-stock/machiasobi/commit/53c0eda4a95388d35b417d466fded59ef61b8337))

# [1.31.0](https://github.com/uchi-stock/machiasobi/compare/v1.30.0...v1.31.0) (2026-12-28)


### Features

* **docs:** move the docs site from CloudFront to GitHub Pages ([f1ba57e](https://github.com/uchi-stock/machiasobi/commit/f1ba57e7921f38c6d3a28e5dcdca980e0931ecb2))

# [1.30.0](https://github.com/uchi-stock/machiasobi/compare/v1.29.2...v1.30.0) (2026-12-28)


### Features

* **docs:** publish the docs as a mobile-friendly site under /docs/ ([78de874](https://github.com/uchi-stock/machiasobi/commit/78de874fc7123ff4150403c664567151f027e302))

## [1.29.2](https://github.com/uchi-stock/machiasobi/compare/v1.29.1...v1.29.2) (2026-12-24)


### Bug Fixes

* **api:** CORSの既定の許可元を、新しい配信先にする ([#614](https://github.com/uchi-stock/machiasobi/issues/614)) ([59da274](https://github.com/uchi-stock/machiasobi/commit/59da274a91c7eec2770d967a9f627e827db1c62a)), closes [#607](https://github.com/uchi-stock/machiasobi/issues/607)

## [1.29.1](https://github.com/uchi-stock/machiasobi/compare/v1.29.0...v1.29.1) (2026-12-24)


### Bug Fixes

* 着いたあとに位置がずれても、問題の画面と入力中の文字を残す ([#601](https://github.com/uchi-stock/machiasobi/issues/601)) ([#608](https://github.com/uchi-stock/machiasobi/issues/608)) ([98ebe49](https://github.com/uchi-stock/machiasobi/commit/98ebe495629ed05af1307679a9008f977d783971))

# [1.29.0](https://github.com/uchi-stock/machiasobi/compare/v1.28.0...v1.29.0) (2026-12-24)


### Features

* 画面の固定の文言を、運営画面から区分ごとに差し替えられるようにする ([#600](https://github.com/uchi-stock/machiasobi/issues/600)) ([#604](https://github.com/uchi-stock/machiasobi/issues/604)) ([fc2295b](https://github.com/uchi-stock/machiasobi/commit/fc2295b1773459f96bf1468b79aae57183a4cf98))

# [1.28.0](https://github.com/uchi-stock/machiasobi/compare/v1.27.2...v1.28.0) (2026-12-24)


### Bug Fixes

* **lint:** do not lint symlinks into dev-standards; correct the BOT_TOKEN note ([#593](https://github.com/uchi-stock/machiasobi/issues/593)) ([fa12e54](https://github.com/uchi-stock/machiasobi/commit/fa12e5411f8b29a24b505a0858086b945eea172f))


### Features

* ランディングの主催・協力の団体名を、運営画面から足せるようにする ([#590](https://github.com/uchi-stock/machiasobi/issues/590)) ([#592](https://github.com/uchi-stock/machiasobi/issues/592)) ([49f02c3](https://github.com/uchi-stock/machiasobi/commit/49f02c3e5ba67542e2142293ed7c0511cb8f4fe8))

## [1.27.2](https://github.com/uchi-stock/machiasobi/compare/v1.27.1...v1.27.2) (2026-12-24)


### Bug Fixes

* **frontend:** 加速度の1軸欠け・NaNを採用せず重力込みの値へフォールバックする ([#582](https://github.com/uchi-stock/machiasobi/issues/582)) ([a4bba62](https://github.com/uchi-stock/machiasobi/commit/a4bba6258c0332358bfbbdea0d4e9dedb9a9f8d1))

## [1.27.1](https://github.com/uchi-stock/machiasobi/compare/v1.27.0...v1.27.1) (2026-12-23)


### Bug Fixes

* **frontend:** コンパス無効時の-1を向きとして扱わない ([#575](https://github.com/uchi-stock/machiasobi/issues/575)) ([5fa14d3](https://github.com/uchi-stock/machiasobi/commit/5fa14d305354ec0ac6f18372a93e07f587fbdfc5)), closes [#462](https://github.com/uchi-stock/machiasobi/issues/462)

# [1.27.0](https://github.com/uchi-stock/machiasobi/compare/v1.26.6...v1.27.0) (2026-12-23)


### Features

* cap answer attempts at 10 per 5 minutes per question ([#572](https://github.com/uchi-stock/machiasobi/issues/572)) ([7b4a060](https://github.com/uchi-stock/machiasobi/commit/7b4a060cf4655de9ee6390389b34bbea4ba20298))

## [1.26.6](https://github.com/uchi-stock/machiasobi/compare/v1.26.5...v1.26.6) (2026-12-23)


### Bug Fixes

* answer 400, not 500, when the request body is not an object ([#565](https://github.com/uchi-stock/machiasobi/issues/565)) ([1fdd8b9](https://github.com/uchi-stock/machiasobi/commit/1fdd8b9c8d252ad3fe003dc6b817480094402d69))
* **ci:** show which alarms the health check read, and add a notification dry run ([#561](https://github.com/uchi-stock/machiasobi/issues/561)) ([beb4e5e](https://github.com/uchi-stock/machiasobi/commit/beb4e5e7aa73fed23248cf9c92d11d61c869f4d8))

## [1.26.5](https://github.com/uchi-stock/machiasobi/compare/v1.26.4...v1.26.5) (2026-12-23)


### Bug Fixes

* stop printing LINE API responses to the public Actions log ([#557](https://github.com/uchi-stock/machiasobi/issues/557)) ([abfc164](https://github.com/uchi-stock/machiasobi/commit/abfc164309b8939dc6f34e094dc3ea2350627c17))

## [1.26.4](https://github.com/uchi-stock/machiasobi/compare/v1.26.3...v1.26.4) (2026-12-23)


### Bug Fixes

* 共有・レーダーの保存に、保持期間(TTL)を付ける ([#553](https://github.com/uchi-stock/machiasobi/issues/553)) ([#555](https://github.com/uchi-stock/machiasobi/issues/555)) ([1847b82](https://github.com/uchi-stock/machiasobi/commit/1847b8263a9cdaf4b752be04113f6576c227e438))

## [1.26.3](https://github.com/uchi-stock/machiasobi/compare/v1.26.2...v1.26.3) (2026-12-20)


### Bug Fixes

* **frontend:** APIのURL末尾スラッシュで通信先が//にならないようにする ([#462](https://github.com/uchi-stock/machiasobi/issues/462)) ([#534](https://github.com/uchi-stock/machiasobi/issues/534)) ([eb38d7f](https://github.com/uchi-stock/machiasobi/commit/eb38d7f67665180a63b35df31daf2c97d9bda4c5))

## [1.26.2](https://github.com/uchi-stock/machiasobi/compare/v1.26.1...v1.26.2) (2026-12-20)


### Bug Fixes

* **frontend:** グループ・役の選択で通信失敗時に案内して選び直せるようにする ([#462](https://github.com/uchi-stock/machiasobi/issues/462)) ([#532](https://github.com/uchi-stock/machiasobi/issues/532)) ([9116388](https://github.com/uchi-stock/machiasobi/commit/9116388033da125d2f60163e67ee60f0fd7e4b99))

## [1.26.1](https://github.com/uchi-stock/machiasobi/compare/v1.26.0...v1.26.1) (2026-12-19)


### Bug Fixes

* **frontend:** 開催開始日時が不正でもInvalid Dateを表示しない ([#462](https://github.com/uchi-stock/machiasobi/issues/462)) ([#523](https://github.com/uchi-stock/machiasobi/issues/523)) ([a6f63a8](https://github.com/uchi-stock/machiasobi/commit/a6f63a803fbc4d0a51ef76eb9f358126c2a27e34))

# [1.26.0](https://github.com/uchi-stock/machiasobi/compare/v1.25.1...v1.26.0) (2026-12-18)


### Features

* ask three optional profile questions after the survey and count them ([#410](https://github.com/uchi-stock/machiasobi/issues/410)) ([#491](https://github.com/uchi-stock/machiasobi/issues/491)) ([a3045c1](https://github.com/uchi-stock/machiasobi/commit/a3045c134ca5f9939eeaa2db3c0695f08adccb5b))

## [1.25.1](https://github.com/uchi-stock/machiasobi/compare/v1.25.0...v1.25.1) (2026-12-18)


### Bug Fixes

* cap LINE pushes per person per day and reset link tries daily ([#481](https://github.com/uchi-stock/machiasobi/issues/481)) ([5a52aba](https://github.com/uchi-stock/machiasobi/commit/5a52aba12d899fea5968b4ef679477a8af2bce3b)), closes [#351](https://github.com/uchi-stock/machiasobi/issues/351)

# [1.25.0](https://github.com/uchi-stock/machiasobi/compare/v1.24.0...v1.25.0) (2026-12-18)


### Features

* 競合解消済みの変更をまとめる ([#467](https://github.com/uchi-stock/machiasobi/issues/467)) ([96df856](https://github.com/uchi-stock/machiasobi/commit/96df8563ab4ec4ff001fbc8b185f02f5e89ffb35)), closes [#462](https://github.com/uchi-stock/machiasobi/issues/462)

# [1.24.0](https://github.com/uchi-stock/machiasobi/compare/v1.23.1...v1.24.0) (2026-12-17)


### Features

* 棚卸しで進められる変更をまとめる ([#463](https://github.com/uchi-stock/machiasobi/issues/463)) ([be20354](https://github.com/uchi-stock/machiasobi/commit/be20354643bee13122030b178ced84db1e34f6ef)), closes [#462](https://github.com/uchi-stock/machiasobi/issues/462)

## [1.23.1](https://github.com/uchi-stock/machiasobi/compare/v1.23.0...v1.23.1) (2026-12-17)


### Bug Fixes

* **radar:** 簡易表示では距離をサーバーから返さない ([#453](https://github.com/uchi-stock/machiasobi/issues/453)) ([7ff8dcd](https://github.com/uchi-stock/machiasobi/commit/7ff8dcdc406d5996184161c4ad3c946496019a70)), closes [#379](https://github.com/uchi-stock/machiasobi/issues/379)

# [1.23.0](https://github.com/uchi-stock/machiasobi/compare/v1.22.0...v1.23.0) (2026-12-15)


### Features

* show spot name and address as plain text in the staff form ([#446](https://github.com/uchi-stock/machiasobi/issues/446)) ([ac9d16b](https://github.com/uchi-stock/machiasobi/commit/ac9d16bfe7a27ee6c151b1ef892366377e71107d))

# [1.22.0](https://github.com/uchi-stock/machiasobi/compare/v1.21.1...v1.22.0) (2026-12-15)


### Features

* keep the address of a spot and show it in the staff screen ([#444](https://github.com/uchi-stock/machiasobi/issues/444)) ([7c77963](https://github.com/uchi-stock/machiasobi/commit/7c77963525c83edda2fee690ec3f49b058deb533))

## [1.21.1](https://github.com/uchi-stock/machiasobi/compare/v1.21.0...v1.21.1) (2026-12-15)


### Bug Fixes

* resolve short map URLs that carry only an address in q= ([#442](https://github.com/uchi-stock/machiasobi/issues/442)) ([9277b4b](https://github.com/uchi-stock/machiasobi/commit/9277b4b413ed99ba13166aef5e03563510440b8b))

# [1.21.0](https://github.com/uchi-stock/machiasobi/compare/v1.20.0...v1.21.0) (2026-12-15)


### Features

* fix spot location and name from the map URL; hide lat/lng ([#440](https://github.com/uchi-stock/machiasobi/issues/440)) ([450e022](https://github.com/uchi-stock/machiasobi/commit/450e022173c53ee80fd23c6c7fe14c622fea32f8))

# [1.20.0](https://github.com/uchi-stock/machiasobi/compare/v1.19.0...v1.20.0) (2026-12-15)


### Features

* update coordinates and name from the map URL when a spot is saved ([#438](https://github.com/uchi-stock/machiasobi/issues/438)) ([8cda527](https://github.com/uchi-stock/machiasobi/commit/8cda527262c850dea9270138088cad5fcedb4d40))

# [1.19.0](https://github.com/uchi-stock/machiasobi/compare/v1.18.0...v1.19.0) (2026-12-15)


### Features

* 問題の位置を、GoogleマップのURLから設定する ([#435](https://github.com/uchi-stock/machiasobi/issues/435)) ([#436](https://github.com/uchi-stock/machiasobi/issues/436)) ([fbb9545](https://github.com/uchi-stock/machiasobi/commit/fbb95451b0d2061632a2596d28d08854622187c3)), closes [js/xss-throu#dom](https://github.com/js/xss-throu/issues/dom) [js/xss-throu#dom](https://github.com/js/xss-throu/issues/dom)

# [1.18.0](https://github.com/uchi-stock/machiasobi/compare/v1.17.0...v1.18.0) (2026-12-15)


### Features

* share with an image card (X) and a save/share-sheet button (Instagram) ([#430](https://github.com/uchi-stock/machiasobi/issues/430)) ([32ccdc3](https://github.com/uchi-stock/machiasobi/commit/32ccdc30df77ccbcc4a8a60c047285bf0c3d6d1f))

# [1.17.0](https://github.com/uchi-stock/machiasobi/compare/v1.16.0...v1.17.0) (2026-12-15)


### Features

* replace the app icon and favicon with the new illustration ([#424](https://github.com/uchi-stock/machiasobi/issues/424)) ([1fc0458](https://github.com/uchi-stock/machiasobi/commit/1fc045850db0f47c4d901b4e7545f3a898cfbfd8))

# [1.16.0](https://github.com/uchi-stock/machiasobi/compare/v1.15.0...v1.16.0) (2026-12-14)


### Features

* 流入経路(src)を、全リンクに付けて、受け取り、経路別に集計する ([#413](https://github.com/uchi-stock/machiasobi/issues/413)) ([#417](https://github.com/uchi-stock/machiasobi/issues/417)) ([1ce687f](https://github.com/uchi-stock/machiasobi/commit/1ce687f73c9271aee50709017409a2c718f8283f))

# [1.15.0](https://github.com/uchi-stock/machiasobi/compare/v1.14.0...v1.15.0) (2026-12-14)


### Features

* keep the poster's X account name with each share submission ([#409](https://github.com/uchi-stock/machiasobi/issues/409)) ([c8ab836](https://github.com/uchi-stock/machiasobi/commit/c8ab836d99b2e54ffef9620f04fb5863a0a2eed1))

# [1.14.0](https://github.com/uchi-stock/machiasobi/compare/v1.13.0...v1.14.0) (2026-12-14)


### Features

* rewrite the landing page from the inception deck ([#404](https://github.com/uchi-stock/machiasobi/issues/404)) ([884dfdb](https://github.com/uchi-stock/machiasobi/commit/884dfdb72363bb438a428e022bdfb22a5c6da416))

# [1.13.0](https://github.com/uchi-stock/machiasobi/compare/v1.12.0...v1.13.0) (2026-12-14)


### Features

* send bot error alerts by email too ([#400](https://github.com/uchi-stock/machiasobi/issues/400)) ([caee08c](https://github.com/uchi-stock/machiasobi/commit/caee08c3db15efce0e5837cc3028cb37a16037bc))

# [1.12.0](https://github.com/uchi-stock/machiasobi/compare/v1.11.0...v1.12.0) (2026-12-14)


### Features

* judge Instagram shares by screenshot with manual review ([#398](https://github.com/uchi-stock/machiasobi/issues/398)) ([26c60f4](https://github.com/uchi-stock/machiasobi/commit/26c60f4beaa44abbc34dcc39cbab2105b5f00912))

# [1.11.0](https://github.com/uchi-stock/machiasobi/compare/v1.10.0...v1.11.0) (2026-12-14)


### Features

* add the official #おらほ祭り hashtag to share texts ([#395](https://github.com/uchi-stock/machiasobi/issues/395)) ([#396](https://github.com/uchi-stock/machiasobi/issues/396)) ([cc535d7](https://github.com/uchi-stock/machiasobi/commit/cc535d787753c5f26e85bb1cb4931db78cf3c343))

# [1.10.0](https://github.com/uchi-stock/machiasobi/compare/v1.9.0...v1.10.0) (2026-12-14)


### Features

* count people who unlocked the radar through a pre-event share ([#358](https://github.com/uchi-stock/machiasobi/issues/358)) ([#392](https://github.com/uchi-stock/machiasobi/issues/392)) ([653b1b9](https://github.com/uchi-stock/machiasobi/commit/653b1b95e614d3f22b2697e1b4898075928fbab9))

# [1.9.0](https://github.com/uchi-stock/machiasobi/compare/v1.8.0...v1.9.0) (2026-12-14)


### Features

* count share icon clicks anonymously and show them in the staff stats ([#349](https://github.com/uchi-stock/machiasobi/issues/349)) ([#389](https://github.com/uchi-stock/machiasobi/issues/389)) ([86d36ae](https://github.com/uchi-stock/machiasobi/commit/86d36ae99ad4e86ac371db7c45235abad72413c0))
* エラー通知をメールにも分けられるようにする ([#352](https://github.com/uchi-stock/machiasobi/issues/352)) ([#390](https://github.com/uchi-stock/machiasobi/issues/390)) ([5382419](https://github.com/uchi-stock/machiasobi/commit/5382419ddb2c0d702f7ec9306b4cd5057a0ffbf0))

# [1.8.0](https://github.com/uchi-stock/machiasobi/compare/v1.7.0...v1.8.0) (2026-12-14)


### Features

* count landing page views and play clicks anonymously ([#365](https://github.com/uchi-stock/machiasobi/issues/365)) ([#386](https://github.com/uchi-stock/machiasobi/issues/386)) ([b2d3c1c](https://github.com/uchi-stock/machiasobi/commit/b2d3c1c02da9354f84b37ca168852c1aff20bab5))

# [1.7.0](https://github.com/uchi-stock/machiasobi/compare/v1.6.0...v1.7.0) (2026-12-13)


### Features

* grant the day-of radar (distance) for a verified share, tied to LINE link ([#384](https://github.com/uchi-stock/machiasobi/issues/384)) ([c8b5787](https://github.com/uchi-stock/machiasobi/commit/c8b5787a5843a21a96110e11b2c6bc35dc9e4db1))

# [1.6.0](https://github.com/uchi-stock/machiasobi/compare/v1.5.0...v1.6.0) (2026-12-13)


### Features

* make BGM off by default with a user toggle ([#382](https://github.com/uchi-stock/machiasobi/issues/382)) ([93c7b24](https://github.com/uchi-stock/machiasobi/commit/93c7b24c45b94d3ad783cee34b9bff24587b0086))

# [1.5.0](https://github.com/uchi-stock/machiasobi/compare/v1.4.0...v1.5.0) (2026-12-13)


### Features

* add campaign registration form to the staff screen ([#369](https://github.com/uchi-stock/machiasobi/issues/369)) ([b8f4a82](https://github.com/uchi-stock/machiasobi/commit/b8f4a8271fe2ade362cec0cfafa2d99e5999fbc3))
* add SNS share icons that open a prefilled post screen ([#371](https://github.com/uchi-stock/machiasobi/issues/371)) ([5ced86c](https://github.com/uchi-stock/machiasobi/commit/5ced86c6ebcb1ce0f06405adc93215b675de1fb1))
* limit SNS share icons to X and Instagram with brand icons ([#373](https://github.com/uchi-stock/machiasobi/issues/373)) ([5abe6c1](https://github.com/uchi-stock/machiasobi/commit/5abe6c1a36809aff0bca3b217560ea53e28be369))
* open the Instagram app directly from the share icon ([#374](https://github.com/uchi-stock/machiasobi/issues/374)) ([913d3e3](https://github.com/uchi-stock/machiasobi/commit/913d3e3e90e17f7abf5beead1bda14a048051679))
* トップをランディングページにする。公開API /landing を追加 ([#365](https://github.com/uchi-stock/machiasobi/issues/365)) ([#372](https://github.com/uchi-stock/machiasobi/issues/372)) ([db8160d](https://github.com/uchi-stock/machiasobi/commit/db8160d3ae42db8ef3dac242154e1d7f5fb15bdf))

# [1.4.0](https://github.com/uchi-stock/machiasobi/compare/v1.3.0...v1.4.0) (2026-12-13)


### Bug Fixes

* allow the public npm contact address and widen a slow test wait ([#321](https://github.com/uchi-stock/machiasobi/issues/321)) ([#322](https://github.com/uchi-stock/machiasobi/issues/322)) ([e5a8cd9](https://github.com/uchi-stock/machiasobi/commit/e5a8cd9378ad7883797ae13e907d0e5cc29cf6fa))
* **frontend:** make the shake sound higher, longer and louder for iPhone ([#214](https://github.com/uchi-stock/machiasobi/issues/214)) ([#299](https://github.com/uchi-stock/machiasobi/issues/299)) ([c09eac9](https://github.com/uchi-stock/machiasobi/commit/c09eac927871c49a720355d9f670e827d86b3b13))
* **frontend:** play the correct-answer sound from a pre-unlocked element for every riddle ([#276](https://github.com/uchi-stock/machiasobi/issues/276)) ([#302](https://github.com/uchi-stock/machiasobi/issues/302)) ([1d2f00e](https://github.com/uchi-stock/machiasobi/commit/1d2f00e0697a24ec2522927c22a6997bd4371593))
* **frontend:** stop LIFF reload loops with a load-rate guard ([#295](https://github.com/uchi-stock/machiasobi/issues/295)) ([#296](https://github.com/uchi-stock/machiasobi/issues/296)) ([817424e](https://github.com/uchi-stock/machiasobi/commit/817424e120240e51f0ab3a5c45716268a034e520))
* restrict staff image URL to allowed schemes ([#346](https://github.com/uchi-stock/machiasobi/issues/346)) ([#347](https://github.com/uchi-stock/machiasobi/issues/347)) ([812488d](https://github.com/uchi-stock/machiasobi/commit/812488d9624b1d5f7ade0d8bb700b123942898bd))
* show who and which riddle in progress notices, notify coop clears ([#311](https://github.com/uchi-stock/machiasobi/issues/311)) ([#312](https://github.com/uchi-stock/machiasobi/issues/312)) ([c6a9ef2](https://github.com/uchi-stock/machiasobi/commit/c6a9ef28ad44440a2872bcdf3914179118ca242d))


### Features

* add pre-participation screen and staff-switchable event mode ([#358](https://github.com/uchi-stock/machiasobi/issues/358)) ([#364](https://github.com/uchi-stock/machiasobi/issues/364)) ([ad958b3](https://github.com/uchi-stock/machiasobi/commit/ad958b33586fbb7a23f0bd4c396c1b43d05350d6))
* add share campaigns, point ledger and submit API ([#358](https://github.com/uchi-stock/machiasobi/issues/358)) ([#362](https://github.com/uchi-stock/machiasobi/issues/362)) ([02cd866](https://github.com/uchi-stock/machiasobi/commit/02cd8661825b5f3924046edaed350c61caec9b1d))
* **bot:** 「リセット」であだ名だけを消せるようにする ([#270](https://github.com/uchi-stock/machiasobi/issues/270)) ([67a01e6](https://github.com/uchi-stock/machiasobi/commit/67a01e6d83a0bf3ca1ef7f3c4c452d8ca5449625)), closes [#269](https://github.com/uchi-stock/machiasobi/issues/269) [#269](https://github.com/uchi-stock/machiasobi/issues/269)
* **bot:** 入力と返答を、あだ名と日時つきで履歴に残す ([#285](https://github.com/uchi-stock/machiasobi/issues/285)) ([#286](https://github.com/uchi-stock/machiasobi/issues/286)) ([bc68df2](https://github.com/uchi-stock/machiasobi/commit/bc68df218f290863894819cd3671eec6535020c1))
* **bot:** 初めてあだ名で呼ぶときに、導入の台詞を出す ([#266](https://github.com/uchi-stock/machiasobi/issues/266)) ([#271](https://github.com/uchi-stock/machiasobi/issues/271)) ([3b76d2f](https://github.com/uchi-stock/machiasobi/commit/3b76d2f85700177055c7c0297de04ddbee4c908b))
* **frontend:** autoplay sound effects and play voice readings by button ([#276](https://github.com/uchi-stock/machiasobi/issues/276)) ([#297](https://github.com/uchi-stock/machiasobi/issues/297)) ([bfee63b](https://github.com/uchi-stock/machiasobi/commit/bfee63bdc84c2af7cfa8dbe32998a2f5b785dfdc))
* **frontend:** BGM・環境音の素材(CC0)を追加 ([#276](https://github.com/uchi-stock/machiasobi/issues/276)) ([#294](https://github.com/uchi-stock/machiasobi/issues/294)) ([326c112](https://github.com/uchi-stock/machiasobi/commit/326c112b031df8a428de4db290ca91bc4a63f101))
* **frontend:** play radar SE when the presence tier rises ([#276](https://github.com/uchi-stock/machiasobi/issues/276)) ([#288](https://github.com/uchi-stock/machiasobi/issues/288)) ([64ec964](https://github.com/uchi-stock/machiasobi/commit/64ec96438716d67f20454bf955e6dab50eae4c35))
* **frontend:** レーダーに端末の向き(コンパス)を使う ([#279](https://github.com/uchi-stock/machiasobi/issues/279)) ([#282](https://github.com/uchi-stock/machiasobi/issues/282)) ([fa7f893](https://github.com/uchi-stock/machiasobi/commit/fa7f893e0410e07a6ea843f067a0033e6b6884e0))
* **frontend:** 妖気探知の試作シーンを聞くボタン ([#276](https://github.com/uchi-stock/machiasobi/issues/276)) ([#293](https://github.com/uchi-stock/machiasobi/issues/293)) ([53c42bd](https://github.com/uchi-stock/machiasobi/commit/53c42bd8329ab4049d14fd647ee0e03c276471b4))
* **frontend:** 序盤のレーダーを、向きと距離で大きくなる反応にする ([#283](https://github.com/uchi-stock/machiasobi/issues/283)) ([#284](https://github.com/uchi-stock/machiasobi/issues/284)) ([cc778f2](https://github.com/uchi-stock/machiasobi/commit/cc778f26d84e89bb64baceb1e0704eaf0966d83a))
* **frontend:** 正解した時に、鈴の効果音(CC0)を鳴らす ([#276](https://github.com/uchi-stock/machiasobi/issues/276)) ([#298](https://github.com/uchi-stock/machiasobi/issues/298)) ([7df5a91](https://github.com/uchi-stock/machiasobi/commit/7df5a91e73c0b45ffa6a398515d37901f7a4c8b3))
* **frontend:** 試作のボイス素材と出典の記録 ([#276](https://github.com/uchi-stock/machiasobi/issues/276)) ([#289](https://github.com/uchi-stock/machiasobi/issues/289)) ([ae73e41](https://github.com/uchi-stock/machiasobi/commit/ae73e411ddc6a47500dd1c04e0cd50390764ca52))
* **frontend:** 音源ファイルの再生とダッキングを行うAudioManagerを足す ([#276](https://github.com/uchi-stock/machiasobi/issues/276)) ([#278](https://github.com/uchi-stock/machiasobi/issues/278)) ([710d62f](https://github.com/uchi-stock/machiasobi/commit/710d62f6e535b9a0bbd665a4c9b7f978e3243639))
* **frontend:** 音響演出のシーン定義と再生の土台を作る ([#277](https://github.com/uchi-stock/machiasobi/issues/277)) ([6adfb37](https://github.com/uchi-stock/machiasobi/commit/6adfb3794b8e3d38790ac880c32a46f919e88f21)), closes [#276](https://github.com/uchi-stock/machiasobi/issues/276) [#276](https://github.com/uchi-stock/machiasobi/issues/276)
* Katabasis II（Scott Buckley）をBGMに追加 ([#276](https://github.com/uchi-stock/machiasobi/issues/276)) ([#305](https://github.com/uchi-stock/machiasobi/issues/305)) ([97c56cc](https://github.com/uchi-stock/machiasobi/commit/97c56ccf2bbfef5091607f930b71802514d13cf8))
* LINE名から作ったあだ名で、botの呼びかけと進行の知らせを行う ([#266](https://github.com/uchi-stock/machiasobi/issues/266)) ([#267](https://github.com/uchi-stock/machiasobi/issues/267)) ([8765a91](https://github.com/uchi-stock/machiasobi/commit/8765a91a912d54f80c2bb9f873d5b388d8b57b42))
* show average solved count (roaming KPI) on staff stats ([#349](https://github.com/uchi-stock/machiasobi/issues/349)) ([#357](https://github.com/uchi-stock/machiasobi/issues/357)) ([bafc867](https://github.com/uchi-stock/machiasobi/commit/bafc867368708ef5e34c5ff6081e849b2e27d19c))
* SNSシェアの投稿URL検証（X）の共通基盤を追加する ([#358](https://github.com/uchi-stock/machiasobi/issues/358)) ([#361](https://github.com/uchi-stock/machiasobi/issues/361)) ([ea9d7df](https://github.com/uchi-stock/machiasobi/commit/ea9d7dfaf6d2422922c7bf4e5e1bc50a4d48eb47))
* street view past-imagery quiz, set from the staff screen ([#291](https://github.com/uchi-stock/machiasobi/issues/291)) ([#323](https://github.com/uchi-stock/machiasobi/issues/323)) ([f61f367](https://github.com/uchi-stock/machiasobi/commit/f61f367de6222d95bfb4e8d790334a7da0f3a004))
* アプリ画面にLINE botの友だち追加リンクを出す ([#355](https://github.com/uchi-stock/machiasobi/issues/355)) ([#356](https://github.com/uchi-stock/machiasobi/issues/356)) ([af43fcf](https://github.com/uchi-stock/machiasobi/commit/af43fcfc970ef1b36dba4bbe5ee7d29e6551dc53))
* システムエラーを管理者のLINEへ通知する ([#308](https://github.com/uchi-stock/machiasobi/issues/308)) ([#309](https://github.com/uchi-stock/machiasobi/issues/309)) ([a8becf9](https://github.com/uchi-stock/machiasobi/commit/a8becf9a6f3374ffdf612f1ce4a3bda6b25e7e1a))
* レーダーの序盤を方向と強さだけにし、切り替えを設定画面で選べるようにする ([#279](https://github.com/uchi-stock/machiasobi/issues/279)) ([#280](https://github.com/uchi-stock/machiasobi/issues/280)) ([aebb591](https://github.com/uchi-stock/machiasobi/commit/aebb5913103cb1d29ac2cd0fd6e87ac289c8c551))
* 振る出題の開始ボタンをなくし、同時に振った人を自動で数える ([#300](https://github.com/uchi-stock/machiasobi/issues/300)) ([#301](https://github.com/uchi-stock/machiasobi/issues/301)) ([30dd1a3](https://github.com/uchi-stock/machiasobi/commit/30dd1a3332dd0ca29c4d85d65dd298076685bb0a))
* 運営画面で、bot会話の履歴を日付ごとに読めるようにする ([#285](https://github.com/uchi-stock/machiasobi/issues/285)) ([#287](https://github.com/uchi-stock/machiasobi/issues/287)) ([bc94150](https://github.com/uchi-stock/machiasobi/commit/bc94150490a732dcb6db12ca183ebe008a242cf4))

# [1.3.0](https://github.com/uchi-stock/machiasobi/compare/v1.2.0...v1.3.0) (2026-12-04)


### Bug Fixes

* **bot:** notify.jsをzipに含め、取りこぼしを防ぐテストを足す([#254](https://github.com/uchi-stock/machiasobi/issues/254)) ([#255](https://github.com/uchi-stock/machiasobi/issues/255)) ([c333c9f](https://github.com/uchi-stock/machiasobi/commit/c333c9f99e763d44f498c20a1b7b8e7affd9fd71))


### Features

* **bot:** 処理の失敗をメトリクスにして、アラームで検知する([#259](https://github.com/uchi-stock/machiasobi/issues/259)) ([#260](https://github.com/uchi-stock/machiasobi/issues/260)) ([f22f16d](https://github.com/uchi-stock/machiasobi/commit/f22f16d27e228d1f1be9b88ffa743431bece645c))
* LINEの中で遊ぶ人は、コード無しで、進行のLINE通知に自動で連携する([#263](https://github.com/uchi-stock/machiasobi/issues/263)) ([#264](https://github.com/uchi-stock/machiasobi/issues/264)) ([9c48cf3](https://github.com/uchi-stock/machiasobi/commit/9c48cf34acd4363d1111be2634e71fda28a56ca2))

# [1.2.0](https://github.com/uchi-stock/machiasobi/compare/v1.1.0...v1.2.0) (2026-12-03)


### Features

* **frontend:** アイコンを、実物に近い羽釜と自然な色にする ([#251](https://github.com/uchi-stock/machiasobi/issues/251)) ([593fda5](https://github.com/uchi-stock/machiasobi/commit/593fda53f8f7c07c03633acf397c37463f6d9c2a)), closes [#249](https://github.com/uchi-stock/machiasobi/issues/249) [#249](https://github.com/uchi-stock/machiasobi/issues/249) [#249](https://github.com/uchi-stock/machiasobi/issues/249) [#249](https://github.com/uchi-stock/machiasobi/issues/249)
* **frontend:** アイコン画像を追加する ([#250](https://github.com/uchi-stock/machiasobi/issues/250)) ([4fabfc1](https://github.com/uchi-stock/machiasobi/commit/4fabfc189be9cce23ab33fdb18f2d39d27e2573f)), closes [#249](https://github.com/uchi-stock/machiasobi/issues/249) [#249](https://github.com/uchi-stock/machiasobi/issues/249)
* 進行をLINEの個別メッセージで知らせる連携([#246](https://github.com/uchi-stock/machiasobi/issues/246)) ([#247](https://github.com/uchi-stock/machiasobi/issues/247)) ([eed080d](https://github.com/uchi-stock/machiasobi/commit/eed080d02a6c3024083803de713122290b9e6b00))

# [1.1.0](https://github.com/uchi-stock/machiasobi/compare/v1.0.0...v1.1.0) (2026-12-03)


### Bug Fixes

* **bot:** crop trivia images to the usable photo and host them ([#242](https://github.com/uchi-stock/machiasobi/issues/242)) ([#243](https://github.com/uchi-stock/machiasobi/issues/243)) ([4b22fff](https://github.com/uchi-stock/machiasobi/commit/4b22fffa1485ce30c2a3406fd3f6fb93e85379d5))


### Features

* **bot:** 雑学をカードで返し、出典のリンクを添える ([#240](https://github.com/uchi-stock/machiasobi/issues/240)) ([#241](https://github.com/uchi-stock/machiasobi/issues/241)) ([b3ebc44](https://github.com/uchi-stock/machiasobi/commit/b3ebc44cc417288eef9ce35bfd8f12e2090d4b95))
* **staff:** 運営画面の入力欄の自動調整と折りたたみの改善 ([#238](https://github.com/uchi-stock/machiasobi/issues/238)) ([#239](https://github.com/uchi-stock/machiasobi/issues/239)) ([37df5d3](https://github.com/uchi-stock/machiasobi/commit/37df5d3ba8f838735a410e9d13d279ab7304f23d))
* 他の参加者の進行を、遊んでいる人へ知らせる ([#244](https://github.com/uchi-stock/machiasobi/issues/244)) ([#245](https://github.com/uchi-stock/machiasobi/issues/245)) ([c5a0861](https://github.com/uchi-stock/machiasobi/commit/c5a08615569d413386c64404b8b51a84f3e2e67f))

# 1.0.0 (2026-12-03)


### Bug Fixes

* **api:** CORSのプリフライトをLambdaで処理し、公開後の実ブラウザ検証を追加 ([#61](https://github.com/uchi-stock/machiasobi/issues/61)) ([2407889](https://github.com/uchi-stock/machiasobi/commit/24078890a34e8daf73a3a03559f9f571cca7cd52)), closes [#13](https://github.com/uchi-stock/machiasobi/issues/13)
* **backend:** ミニアプリから開いても、運営メニューが出るようにする ([#126](https://github.com/uchi-stock/machiasobi/issues/126)) ([#127](https://github.com/uchi-stock/machiasobi/issues/127)) ([9c6731c](https://github.com/uchi-stock/machiasobi/commit/9c6731c1de8c57c757c78c893b6e970cd70885c7))
* **bot:** include chat.js and trivia json in the Lambda zip ([#194](https://github.com/uchi-stock/machiasobi/issues/194)) ([#197](https://github.com/uchi-stock/machiasobi/issues/197)) ([7a9e074](https://github.com/uchi-stock/machiasobi/commit/7a9e07438e2b51f6eec340b7ba4c6051c4361dda))
* **bot:** LINE APIの呼び出しをNodeに替えトークンの空白を除く ([#10](https://github.com/uchi-stock/machiasobi/issues/10)) ([5735a48](https://github.com/uchi-stock/machiasobi/commit/5735a4860920f243468c02214d5340143a9839ba)), closes [#7](https://github.com/uchi-stock/machiasobi/issues/7)
* **bot:** LINE APIの応答を表示して原因を確認できるようにする ([#9](https://github.com/uchi-stock/machiasobi/issues/9)) ([ba9bbe3](https://github.com/uchi-stock/machiasobi/commit/ba9bbe36eeb6f7772ba160929977b988cc145a1c)), closes [#7](https://github.com/uchi-stock/machiasobi/issues/7)
* **bot:** LLMの出力のJSON救済を、共通パターンに沿って取り入れる ([#78](https://github.com/uchi-stock/machiasobi/issues/78)) ([8370afa](https://github.com/uchi-stock/machiasobi/commit/8370afae3fb69f9891c3aaa6482627da0a1b85d8)), closes [#63](https://github.com/uchi-stock/machiasobi/issues/63) [#64](https://github.com/uchi-stock/machiasobi/issues/64)
* **ci:** 自動マージ後にworkflowが起動するようBOT_TOKENを引き継ぐ ([#5](https://github.com/uchi-stock/machiasobi/issues/5)) ([f014297](https://github.com/uchi-stock/machiasobi/commit/f014297e60a7ba49b414ae6115642f7cf6dac037)), closes [#1](https://github.com/uchi-stock/machiasobi/issues/1) [#2](https://github.com/uchi-stock/machiasobi/issues/2)
* **ci:** 自動マージ後にworkflowが起動するようBOT_TOKENを引き継ぐ ([#6](https://github.com/uchi-stock/machiasobi/issues/6)) ([888dca0](https://github.com/uchi-stock/machiasobi/commit/888dca0c08f965c046acde9157f56a2b6fdc645c)), closes [#1](https://github.com/uchi-stock/machiasobi/issues/1) [#2](https://github.com/uchi-stock/machiasobi/issues/2)
* **deps:** update dependency bootstrap to v5.3.9 ([#163](https://github.com/uchi-stock/machiasobi/issues/163)) ([bc818b9](https://github.com/uchi-stock/machiasobi/commit/bc818b97900216d21ee9fb1865c2a96c575b8fc0))
* **sfx:** also play tones via audio elements for iPhone silent switch ([#214](https://github.com/uchi-stock/machiasobi/issues/214)) ([#231](https://github.com/uchi-stock/machiasobi/issues/231)) ([5d9de02](https://github.com/uchi-stock/machiasobi/commit/5d9de02dbfa1b4070a59ac61eb6de5f36b540e03))
* **sfx:** build a valid 1s silent WAV so looping audio no longer freezes the page ([#220](https://github.com/uchi-stock/machiasobi/issues/220)) ([#221](https://github.com/uchi-stock/machiasobi/issues/221)) ([a1cdb9a](https://github.com/uchi-stock/machiasobi/commit/a1cdb9ac125e0b12e30765105fc1f885aa48eaa3))
* **sfx:** resume suspended audio and play silent audio so shake sounds work on iPhone ([#214](https://github.com/uchi-stock/machiasobi/issues/214)) ([#215](https://github.com/uchi-stock/machiasobi/issues/215)) ([6158b95](https://github.com/uchi-stock/machiasobi/commit/6158b9564e6a4a3bf154631c78b8333c80c55cd5))
* stop staff page login loop by using the mini app LIFF ID ([#192](https://github.com/uchi-stock/machiasobi/issues/192)) ([2021098](https://github.com/uchi-stock/machiasobi/commit/2021098e9b192f2eaa04a27b1b2b692528548f5d)), closes [#191](https://github.com/uchi-stock/machiasobi/issues/191)
* **ui:** show build number as app version ([#227](https://github.com/uchi-stock/machiasobi/issues/227)) ([#228](https://github.com/uchi-stock/machiasobi/issues/228)) ([354a5df](https://github.com/uchi-stock/machiasobi/commit/354a5dfce0d3468789653443861929963ce26df8))
* **ui:** shrink coop counter label, serve e2e images, add diagnosis tests ([#224](https://github.com/uchi-stock/machiasobi/issues/224), [#206](https://github.com/uchi-stock/machiasobi/issues/206)) ([#226](https://github.com/uchi-stock/machiasobi/issues/226)) ([e3259ab](https://github.com/uchi-stock/machiasobi/commit/e3259abcd93f212ca0beadf0f8074e5cbb02084f))
* 運営画面に入れない不具合(ルートの転送が、LINEの戻りを捨てていた) ([#190](https://github.com/uchi-stock/machiasobi/issues/190)) ([08f703b](https://github.com/uchi-stock/machiasobi/commit/08f703b2da9f66c8acc014523628bd44e62f62f8)), closes [#189](https://github.com/uchi-stock/machiasobi/issues/189) [#189](https://github.com/uchi-stock/machiasobi/issues/189)


### Features

* **api:** コンテンツを運営画面からバックエンドへ保存できるようにする ([#82](https://github.com/uchi-stock/machiasobi/issues/82)) ([89ad2e6](https://github.com/uchi-stock/machiasobi/commit/89ad2e6d846dc238d96c84672dc3e1435e8d0f18)), closes [#81](https://github.com/uchi-stock/machiasobi/issues/81)
* **api:** つぶやきの確認・承認・却下・削除の運営用APIと画面を追加 ([#72](https://github.com/uchi-stock/machiasobi/issues/72)) ([2231157](https://github.com/uchi-stock/machiasobi/commit/2231157708d975af25e27b998e91eac812c83552)), closes [#66](https://github.com/uchi-stock/machiasobi/issues/66)
* **api:** 位置・回答判定をサーバー側へ移し、標準のOSLS構成で実装 ([#56](https://github.com/uchi-stock/machiasobi/issues/56)) ([6c98e8b](https://github.com/uchi-stock/machiasobi/commit/6c98e8baf307fc6323b9f16ac5c79c7de50108a9)), closes [#43](https://github.com/uchi-stock/machiasobi/issues/43) [#44](https://github.com/uchi-stock/machiasobi/issues/44) [#45](https://github.com/uchi-stock/machiasobi/issues/45) [#46](https://github.com/uchi-stock/machiasobi/issues/46) [#48](https://github.com/uchi-stock/machiasobi/issues/48)
* **api:** 参加状況を、個人を特定しない件数で計測し、運営画面に出す ([#77](https://github.com/uchi-stock/machiasobi/issues/77)) ([fc508d6](https://github.com/uchi-stock/machiasobi/commit/fc508d6dbc7f37fa7fcff9fa8c95a1e768675f26)), closes [#53](https://github.com/uchi-stock/machiasobi/issues/53)
* **api:** 引換コードの使用済み処理と窓口用画面、個人情報の方針を追加 ([#59](https://github.com/uchi-stock/machiasobi/issues/59)) ([0613bc8](https://github.com/uchi-stock/machiasobi/commit/0613bc83845ea10e4606ce362f7177ea2670b388)), closes [#22](https://github.com/uchi-stock/machiasobi/issues/22) [#25](https://github.com/uchi-stock/machiasobi/issues/25)
* **api:** 運営・窓口の認証をLINEユーザーのスタッフ名簿にする ([#80](https://github.com/uchi-stock/machiasobi/issues/80)) ([a80e55d](https://github.com/uchi-stock/machiasobi/commit/a80e55d4bea909fa399f5279b27efa93a09f5e26)), closes [#79](https://github.com/uchi-stock/machiasobi/issues/79)
* **backend:** イベント期間と保持期間(TTL)を追加 ([#187](https://github.com/uchi-stock/machiasobi/issues/187)) ([149e211](https://github.com/uchi-stock/machiasobi/commit/149e21169dc47d7deb3a7cb29dc16d4a669560dc)), closes [#54](https://github.com/uchi-stock/machiasobi/issues/54)
* **bot:** LINE botのWebhook受け口を追加 ([#8](https://github.com/uchi-stock/machiasobi/issues/8)) ([f05fdbd](https://github.com/uchi-stock/machiasobi/commit/f05fdbde1df4e68a69b57bb2db6f229a5e4dc412)), closes [#7](https://github.com/uchi-stock/machiasobi/issues/7)
* **bot:** LINEのリッチメニュー(スタート・つぶやく・ヒント)を設定する ([#76](https://github.com/uchi-stock/machiasobi/issues/76)) ([eb4463f](https://github.com/uchi-stock/machiasobi/commit/eb4463f823a45fb4f060b44f5ee6a4c58872bae1)), closes [#28](https://github.com/uchi-stock/machiasobi/issues/28)
* **bot:** オーナーを複数にできるようにする。オーナーが「オーナー招待」でコードを出す ([#167](https://github.com/uchi-stock/machiasobi/issues/167)) ([#168](https://github.com/uchi-stock/machiasobi/issues/168)) ([1fda8ab](https://github.com/uchi-stock/machiasobi/commit/1fda8ab5974926ae4fa83c71f2adb598b27a033e))
* **bot:** カードとリッチメニューの入口を、LINEミニアプリのURLにする ([#118](https://github.com/uchi-stock/machiasobi/issues/118)) ([#122](https://github.com/uchi-stock/machiasobi/issues/122)) ([96de35f](https://github.com/uchi-stock/machiasobi/commit/96de35ffa8fdbf8244a7270e6966dc9717f05f3c))
* **bot:** つぶやきの不適切表現フィルターと、方針の文書を追加 ([#70](https://github.com/uchi-stock/machiasobi/issues/70)) ([33aa54c](https://github.com/uchi-stock/machiasobi/commit/33aa54c8b33e3ccfde9970f875aeec76fd3bf6d7)), closes [#63](https://github.com/uchi-stock/machiasobi/issues/63) [#67](https://github.com/uchi-stock/machiasobi/issues/67)
* **bot:** つぶやきの受付をLINE botへ接続する ([#71](https://github.com/uchi-stock/machiasobi/issues/71)) ([03e5276](https://github.com/uchi-stock/machiasobi/commit/03e5276ac705d24ada05e9ae8b14bf626867b30d)), closes [#62](https://github.com/uchi-stock/machiasobi/issues/62) [#63](https://github.com/uchi-stock/machiasobi/issues/63)
* **bot:** つぶやきの悪用対策として、重複・連投の制限とLLMの1日の上限を足す ([#75](https://github.com/uchi-stock/machiasobi/issues/75)) ([bb6946d](https://github.com/uchi-stock/machiasobi/commit/bb6946d63ffe5f2c42f58af4b0046323a33b44b5)), closes [#68](https://github.com/uchi-stock/machiasobi/issues/68)
* **bot:** 参加者をLINEの表示名で呼ぶ ([#12](https://github.com/uchi-stock/machiasobi/issues/12)) ([56d36e4](https://github.com/uchi-stock/machiasobi/commit/56d36e4738f41328081ceebb8cbc76a06b905004)), closes [#11](https://github.com/uchi-stock/machiasobi/issues/11)
* **bot:** 友だち追加と「スタート」の返事をFlex Message(カード)にする ([#116](https://github.com/uchi-stock/machiasobi/issues/116)) ([#120](https://github.com/uchi-stock/machiasobi/issues/120)) ([bc38212](https://github.com/uchi-stock/machiasobi/commit/bc38212a73e153fdcbbfb83ab8082b50a2871e78))
* **bot:** 承認済みのつぶやきを1日1回要約して、記憶の下書きを作る ([#73](https://github.com/uchi-stock/machiasobi/issues/73)) ([383e716](https://github.com/uchi-stock/machiasobi/commit/383e716afa87b5277833404ca61756e78731bf2a)), closes [#64](https://github.com/uchi-stock/machiasobi/issues/64)
* dev-standards導入と仙川謎解きの最小実装 ([#4](https://github.com/uchi-stock/machiasobi/issues/4)) ([de82ee1](https://github.com/uchi-stock/machiasobi/commit/de82ee1f7f23f1e989dc6719fad3d928cec4e35f)), closes [#1](https://github.com/uchi-stock/machiasobi/issues/1) [#2](https://github.com/uchi-stock/machiasobi/issues/2)
* **frontend:** クリア画面から、LINEの友だちへ誘いのカードを送れるようにする ([#117](https://github.com/uchi-stock/machiasobi/issues/117)) ([#125](https://github.com/uchi-stock/machiasobi/issues/125)) ([676c724](https://github.com/uchi-stock/machiasobi/commit/676c7240e0b369c9ac3818c219da61a217c6f90b))
* **frontend:** ゲーム画面をReactへ移す。現行の画面と同じE2Eを通す ([#101](https://github.com/uchi-stock/machiasobi/issues/101)) ([#114](https://github.com/uchi-stock/machiasobi/issues/114)) ([598edce](https://github.com/uchi-stock/machiasobi/commit/598edce2d84ac03b5fa27ad203d5c5d0ffbf6bc4))
* **frontend:** 新しい画面のLIFF IDを、LINEミニアプリのIDにする ([#118](https://github.com/uchi-stock/machiasobi/issues/118)) ([#121](https://github.com/uchi-stock/machiasobi/issues/121)) ([3495667](https://github.com/uchi-stock/machiasobi/commit/3495667bbeeb1c1702be648c38a0b4aabd506879))
* **frontend:** 標準構成の足場を追加する ([#101](https://github.com/uchi-stock/machiasobi/issues/101)) ([#113](https://github.com/uchi-stock/machiasobi/issues/113)) ([a8c6995](https://github.com/uchi-stock/machiasobi/commit/a8c6995dc3f76330bd0d802097c939d16594ae10))
* **frontend:** 画面の下に、バージョン・コミット・更新日時を出す ([#144](https://github.com/uchi-stock/machiasobi/issues/144)) ([#159](https://github.com/uchi-stock/machiasobi/issues/159)) ([75884f7](https://github.com/uchi-stock/machiasobi/commit/75884f7b3f3f6df910000c6a67865d5895ac4051))
* **hosting:** add S3 + CloudFront hosting stack and deploy workflow ([#198](https://github.com/uchi-stock/machiasobi/issues/198)) ([#200](https://github.com/uchi-stock/machiasobi/issues/200)) ([e9d0d1d](https://github.com/uchi-stock/machiasobi/commit/e9d0d1d6bfeb80a942a49f61e5d8a435defbd00d))
* **hosting:** 旧Pagesを転送だけにし、公開後の確認をCloudFront側へ移す ([#198](https://github.com/uchi-stock/machiasobi/issues/198)) ([#209](https://github.com/uchi-stock/machiasobi/issues/209)) ([4cb4f96](https://github.com/uchi-stock/machiasobi/commit/4cb4f96391d1cd6bd63f9a37b8b00e5c84677802))
* **ops:** add LINE bot Lambda alarms and include them in the daily health check ([#205](https://github.com/uchi-stock/machiasobi/issues/205)) ([#219](https://github.com/uchi-stock/machiasobi/issues/219)) ([0f342c7](https://github.com/uchi-stock/machiasobi/commit/0f342c7fd17b2b7852c1fe12ffd73046b16b1d08))
* **site:** LIFF IDを設定してLINEログインを有効にする ([#60](https://github.com/uchi-stock/machiasobi/issues/60)) ([e69db36](https://github.com/uchi-stock/machiasobi/commit/e69db3631cdf776dc457f4cd5159d008f1a53603)), closes [#13](https://github.com/uchi-stock/machiasobi/issues/13)
* **site:** LINEログインの名前とアイコンを表示する ([#14](https://github.com/uchi-stock/machiasobi/issues/14)) ([9633086](https://github.com/uchi-stock/machiasobi/commit/963308628f72eff3096157225eba2cc9d442a131)), closes [#13](https://github.com/uchi-stock/machiasobi/issues/13)
* **site:** スタッフにだけ、運営メニューへのリンクを出す ([#86](https://github.com/uchi-stock/machiasobi/issues/86)) ([22be859](https://github.com/uchi-stock/machiasobi/commit/22be8594921d957f451f08513b2f1cef5bb5e478)), closes [#79](https://github.com/uchi-stock/machiasobi/issues/79)
* **site:** トップページに、没入感を損なわない短い遊び方を載せる ([#89](https://github.com/uchi-stock/machiasobi/issues/89)) ([ecd3977](https://github.com/uchi-stock/machiasobi/commit/ecd39775dc1dcd465da8ad0943cb647d6d852ccc)), closes [#79](https://github.com/uchi-stock/machiasobi/issues/79) [#42](https://github.com/uchi-stock/machiasobi/issues/42) [#83](https://github.com/uchi-stock/machiasobi/issues/83) [#21](https://github.com/uchi-stock/machiasobi/issues/21) [#2](https://github.com/uchi-stock/machiasobi/issues/2)
* **site:** 位置情報の許可を物語調に説明し、歩きスマホの注意を出す ([#58](https://github.com/uchi-stock/machiasobi/issues/58)) ([d82d35e](https://github.com/uchi-stock/machiasobi/commit/d82d35e73fed41bc93f655b8adc93e1b4fd37f45)), closes [#21](https://github.com/uchi-stock/machiasobi/issues/21) [#52](https://github.com/uchi-stock/machiasobi/issues/52)
* **site:** 承認した町の記憶を掲示し、運営が記憶を承認できるようにする ([#74](https://github.com/uchi-stock/machiasobi/issues/74)) ([702ca0f](https://github.com/uchi-stock/machiasobi/commit/702ca0fb83f54645877a17379f6b2bb8dfcd0029)), closes [#65](https://github.com/uchi-stock/machiasobi/issues/65) [#64](https://github.com/uchi-stock/machiasobi/issues/64)
* **site:** 振る動作の効果音と回数表示、位置情報の出し分け、Pagesの安定化 ([#88](https://github.com/uchi-stock/machiasobi/issues/88)) ([3d2c490](https://github.com/uchi-stock/machiasobi/commit/3d2c4907ec72e91bdf9a91a001c34db0adcb4dda)), closes [#79](https://github.com/uchi-stock/machiasobi/issues/79) [#42](https://github.com/uchi-stock/machiasobi/issues/42) [#83](https://github.com/uchi-stock/machiasobi/issues/83) [#21](https://github.com/uchi-stock/machiasobi/issues/21)
* **site:** 運営画面に、テスト用の答え一覧を足す ([#85](https://github.com/uchi-stock/machiasobi/issues/85)) ([e018977](https://github.com/uchi-stock/machiasobi/commit/e01897715d66a89ad0b4f0456e6c5a60e16d9483)), closes [#45](https://github.com/uchi-stock/machiasobi/issues/45) [#45](https://github.com/uchi-stock/machiasobi/issues/45)
* **site:** 運営画面の入力欄に、協力する人数を足す ([#99](https://github.com/uchi-stock/machiasobi/issues/99)) ([e1d04b8](https://github.com/uchi-stock/machiasobi/commit/e1d04b8de0cb5551b340711d1f7ea8c3218f342d)), closes [#97](https://github.com/uchi-stock/machiasobi/issues/97)
* **staff:** メニューを開いたとき、自動で表示する ([#212](https://github.com/uchi-stock/machiasobi/issues/212)) ([#213](https://github.com/uchi-stock/machiasobi/issues/213)) ([6613d1c](https://github.com/uchi-stock/machiasobi/commit/6613d1c3095b303324b8ef52bf58ba698734aabd))
* **staff:** 運営画面をメニューにし、集計と進捗を表にまとめ、全体の設定に標準値を入れる ([#130](https://github.com/uchi-stock/machiasobi/issues/130)) ([#132](https://github.com/uchi-stock/machiasobi/issues/132)) ([bc6c94e](https://github.com/uchi-stock/machiasobi/commit/bc6c94edb76d7f334f7ae83c94e2f52a1ae4e8e1))
* **test:** 解き終わったあとに、最初からやり直すボタンを足す ([#222](https://github.com/uchi-stock/machiasobi/issues/222)) ([#223](https://github.com/uchi-stock/machiasobi/issues/223)) ([09b987d](https://github.com/uchi-stock/machiasobi/commit/09b987dd0767f10daf613893a7556fb5a9dc01a4)), closes [#220](https://github.com/uchi-stock/machiasobi/issues/220)
* **ui:** remove location and sound buttons, start automatically ([#232](https://github.com/uchi-stock/machiasobi/issues/232)) ([#233](https://github.com/uchi-stock/machiasobi/issues/233)) ([2c4c3c5](https://github.com/uchi-stock/machiasobi/commit/2c4c3c5770e95ccca8c39b0ead04335ceca47419))
* **ui:** フォントとCSSを開発共通に揃える ([#210](https://github.com/uchi-stock/machiasobi/issues/210)) ([#211](https://github.com/uchi-stock/machiasobi/issues/211)) ([be4d7b9](https://github.com/uchi-stock/machiasobi/commit/be4d7b97be0d598c044820188836b75a92e2b219))
* コンテンツを、フォームで1問ずつ登録できるようにする ([#93](https://github.com/uchi-stock/machiasobi/issues/93)) ([5088f38](https://github.com/uchi-stock/machiasobi/commit/5088f38eff8f0241752f8ed7b6f975917d82db1a)), closes [#92](https://github.com/uchi-stock/machiasobi/issues/92) [#49](https://github.com/uchi-stock/machiasobi/issues/49)
* ソロの救済(ほかの役の手がかり)と、店先のQRの店主の一言を追加する ([#91](https://github.com/uchi-stock/machiasobi/issues/91)) ([c270a87](https://github.com/uchi-stock/machiasobi/commit/c270a872fdb538fdfac40a9c9518a912192d0689)), closes [#23](https://github.com/uchi-stock/machiasobi/issues/23) [#30](https://github.com/uchi-stock/machiasobi/issues/30)
* 出題の画像・回答の音声入力・加速度センサー(振る/じっとする)に対応する ([#84](https://github.com/uchi-stock/machiasobi/issues/84)) ([bfb2fd8](https://github.com/uchi-stock/machiasobi/commit/bfb2fd885687f0ddaca1fc652ae33288e6ec53da)), closes [#83](https://github.com/uchi-stock/machiasobi/issues/83) [#35](https://github.com/uchi-stock/machiasobi/issues/35) [#36](https://github.com/uchi-stock/machiasobi/issues/36)
* 出題の画像をファイルで登録でき、問題一覧にアイコンで出す ([#95](https://github.com/uchi-stock/machiasobi/issues/95)) ([a8cba37](https://github.com/uchi-stock/machiasobi/commit/a8cba3796349dce69b204c109b94251b0a09f3f9)), closes [#94](https://github.com/uchi-stock/machiasobi/issues/94)
* 効果測定の指標を拡充する(所要時間・時間帯・引換率・体験後の質問・つぶやき件数) ([#96](https://github.com/uchi-stock/machiasobi/issues/96)) ([eb5dcb0](https://github.com/uchi-stock/machiasobi/commit/eb5dcb0f51cc9c83e48b299b6eb3bfdaba9c5e1b)), closes [#90](https://github.com/uchi-stock/machiasobi/issues/90)
* 参加者が、おとな・こどもを選べるようにし、問題・最後の合言葉などを区分ごとに分ける ([#179](https://github.com/uchi-stock/machiasobi/issues/179)) ([#180](https://github.com/uchi-stock/machiasobi/issues/180)) ([b2e0901](https://github.com/uchi-stock/machiasobi/commit/b2e0901351b8d41db191ce3ccad41141e166cd54)), closes [#150](https://github.com/uchi-stock/machiasobi/issues/150)
* 導入文・最後の問い・クリア画面の文言を、運営画面から設定できるようにする ([#123](https://github.com/uchi-stock/machiasobi/issues/123)) ([#124](https://github.com/uchi-stock/machiasobi/issues/124)) ([9075643](https://github.com/uchi-stock/machiasobi/commit/9075643e532f894d690abbbac63479149d506837))
* 現行の静的な画面を、React版へのリダイレクトに置き換える ([#185](https://github.com/uchi-stock/machiasobi/issues/185)) ([#186](https://github.com/uchi-stock/machiasobi/issues/186)) ([1c47d16](https://github.com/uchi-stock/machiasobi/commit/1c47d1670c45f21127965ba15c6d950dacd0166a))
* 画面のエラーを、APIへ報告し、運営画面に直近の一覧を出す。初期の読み込み表示と、再試行を入れる ([#110](https://github.com/uchi-stock/machiasobi/issues/110), [#111](https://github.com/uchi-stock/machiasobi/issues/111)) ([#184](https://github.com/uchi-stock/machiasobi/issues/184)) ([f538d67](https://github.com/uchi-stock/machiasobi/commit/f538d670440b778ac2701bf6e044339009813c8c))
* 複数人で協力しないとクリアできない出題(同時に振る)を追加する ([#98](https://github.com/uchi-stock/machiasobi/issues/98)) ([2f2fe71](https://github.com/uchi-stock/machiasobi/commit/2f2fe713a844d5420a6292869c1504a7796e8d79)), closes [#97](https://github.com/uchi-stock/machiasobi/issues/97) [#31](https://github.com/uchi-stock/machiasobi/issues/31)
* 運営画面に、参加者と進捗の一覧を出す ([#128](https://github.com/uchi-stock/machiasobi/issues/128)) ([#129](https://github.com/uchi-stock/machiasobi/issues/129)) ([0d4a3df](https://github.com/uchi-stock/machiasobi/commit/0d4a3df94667f4256a10cff55599e2a1e4484c8d))
* 雨天コース(屋内のスポットだけを案内する) ([#188](https://github.com/uchi-stock/machiasobi/issues/188)) ([29da92d](https://github.com/uchi-stock/machiasobi/commit/29da92d838f759e96784d92cdca705e8ee931b5f)), closes [#24](https://github.com/uchi-stock/machiasobi/issues/24)
