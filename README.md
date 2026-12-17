# EcologicaLite v1R

植物・草食・肉食の循環を観察しながら、能力選択によって生態系を育てる私用ブラウザゲーム。

**状態: 完成**

## Play

GitHub Pages:

https://mmhoneyring-coder.github.io/ecologicalite-preview/

PCとスマホは同じゲーム状態・同じシミュレーションを使用し、画面幅に応じてレイアウトだけを変更する。

## 完成基準

最終完成判定: **2026-09-04**

- 最終ゲーム内容checkpoint: `1d0d05ae05b11d7954fdd6db63ae1889757505c5`
- final snapshot: `snapshot/v1r-final-2026-09-04`
- 初回開発完了checkpoint: `b565c8bfa580c2730b4ce1c4b08e71bb287cfc83`
- initial snapshot: `snapshot/v1r-complete-2026-09-02`

2026-09-04にUI・演出・通常能力・SET能力・得点設計まで再確認し、現行状態を完成版とした。以後は明確な不具合、または実プレイで具体的な改善理由が出た場合のみ修正し、能動的なUI・演出・バランス探索は行わない。

## ゲーム概要

- 2 SET × 6 STAGE = 12 STAGE
- 植物・草食・肉食・死体による生態系
- 能力選択による間接介入
- SET能力 + 通常能力
- 摂食・捕食・繁殖・生存を評価する得点
- seedによる再現
- 同seedの「やり直し」と新seedの「最初から」
- STAGE単位の分析CSVコピー
- 個体選択とHP表示
- 得点グラフ
- 取得能力の効果説明
- ゲームガイド / 詳細データ / 内部仕様
- 再生速度 1× / 4× / 8×

## 正本ドキュメント

現在仕様・履歴は以下を正本とする。

- [現在仕様](docs/SPEC.md)
- [現在のバランス基準値](docs/BALANCE.md)
- [主要な開発記録](docs/DEVELOPMENT_LOG.md)
- [生態系シミュレーション案件の系譜](docs/HISTORY.md)
- [v1.0完成仕様アーカイブ](docs/archive/v1.0/SPEC.md)
- [v1.0復元情報](docs/archive/v1.0/RESTORE.md)

旧Google Docs、旧runner、旧manifest、途中HTML等は履歴・検証資料であり、現在仕様の正本にはしない。

## v1.0との関係

v1.0は2026-08-29に一度完成したPCブラウザ版であり、現在のv1Rとは別の完成版として保存する。

v1Rはv1.0を土台に、マップ・移動テンポ・HP・繁栄設計を「個体を追って見て楽しい」方向へ再設計した系統。既存のv2構想とは別物。

## 編集と配布

編集用の正本は `src/`。ルートの `index.html` は GitHub Pages とオフライン配布用に生成する。直接の修正は次の生成時に消える。

| ファイル | 担当 |
| --- | --- |
| `src/index.html` | 画面構造と各要素の ID |
| `src/style.css` | 共通スタイル、画面方向と幅に応じた配置 |
| `src/game.js` | 生態系、乱数、得点、ステージ進行、設定、CSV の生成 |
| `src/ui.js` | 盤面とグラフの描画、入力、能力表示、保存、画面サイズ調整 |
| `src/assets.js` | 盤面とアイコンで共有する PNG データ |

Node.js 20 以上で、リポジトリのルートから実行する。ビルドに外部パッケージは不要。

```sh
node tools/build.mjs
node tools/build.mjs --check
```

開発時はローカルの静的 HTTP サーバーで `/src/index.html` を開く。配布版はルートの `index.html` だけで直接起動できる。itch.io 向けにはこのファイルを ZIP の直下に入れる。変更時は編集用ファイルと再生成した配布版を一緒にコミットする。

UI は `game.js` の V1R を呼び出す。ゲーム処理は DOM や画像に依存しない。既存のバランス診断は生成後の `v1r-runtime` を参照するため、診断前にも再生成する。HTML 内の `v1r-release` は旧版の由来を示す記録。

## バランス調整のルール

数値だけを調整する場合:

1. 現在値を `docs/BALANCE.md` で確認する。
2. 変更前後を同一seed等で比較する。
3. RNG・得点計算・ゲーム構造を意図せず変更していないことを確認する。
4. 採用した変更値を `BALANCE.md` に反映する。
5. 意味のある理由・検証結果を `DEVELOPMENT_LOG.md` に残す。

平均得点を揃えること自体を目的にはせず、循環、繁栄、難易度、失敗リスク、得点上限、能力相性を併せて評価する。

## 公開について

GitHub Pagesは実機確認・私用プレイのための配信経路として使用する。ページには検索エンジン向けの `noindex / nofollow / noarchive` を設定している。
