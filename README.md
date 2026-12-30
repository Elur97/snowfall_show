# 降雪量イラストマップ (snowfall_show)

気象庁アメダスの積雪深・降雪量を全国336地点分取得し、地図と雪の山イラストで
表示する Web アプリです。サーバー不要の静的サイトで、ブラウザから気象庁の
公開 JSON を直接取得します。

**公開URL**: https://elur97.github.io/snowfall_show/

- 積雪深 / 24時間降雪量の2指標を切り替え（3時間・6時間は画面が煩雑になるので出していない）
- 都道府県 → 市町村の連動プルダウン、地点名検索
- 全国表示は都道府県ごとの最大値を円の大きさで表示。クリックでその県に絞り込み、
  地点ごとの円に切り替わる（地図はパン・ズーム可能）
- 選択地点は雪の山イラスト（高さが cm に比例、物差し付き）で表示
- データは気象庁の解析更新に合わせ1時間ごとに更新される値を表示。
  取得に失敗した場合は前回取得分（ブラウザ内保存）を観測時刻付きで表示し続ける

## データソース

| データ | 取得元 | 備考 |
| --- | --- | --- |
| 積雪深・降雪量 | 気象庁「今後の雪」アメダス観測値 GeoJSON（`bosai/jmatile/data/snow/.../amds_snowd` ほか） | 1時間ごと更新。`remark == "8"` の地点のみ有効値として扱い、非観測（`32767`）を 0 と混同しない |
| 気温 | 気象庁アメダス最新値（`bosai/amedas/data/map/*.json`） | 品質フラグ 0 の値のみ。取れなくても積雪表示は止めない |
| 地点マスタ（都道府県・市町村・標高） | 気象庁「地域気象観測所一覧」`ame_master.zip` | 積雪観測地点のみ抽出して生成ファイル化（`src/infra/stationMaster.ts`、再生成手順はファイル冒頭） |
| 地図タイル | OpenStreetMap（Leaflet で表示） | API キー不要。地名は日本語表示 |

出典表記: 気象庁ホームページのコンテンツ利用条件に従い、画面内に「出典: 気象庁」を
明示しています。地図データは © OpenStreetMap contributors です。

> 気象庁の JSON は公式に外部提供が保証された API ではありません（2026-12-30 時点で
> `Access-Control-Allow-Origin: *` を実測し、ブラウザから直接取得できることを確認）。
> 形式が変わった場合は zod 検証で弾かれ、前回データの表示を継続します。

## アーキテクチャ

層を分離し、外部形式の知識をインフラ層に閉じ込めています。
バックエンドはなく、すべてブラウザ内で完結します。

```
src/
  domain/snow.ts          指標・段階分類・ランキング・集計（純粋関数）
  domain/snow.test.ts
  infra/jma.ts            気象庁データの取得と正規化（zod 検証、パース関数は純粋関数）
  infra/jma.test.ts
  infra/stationMaster.ts  地点マスタ（生成ファイル）
  infra/snapshotStore.ts  前回スナップショットの localStorage 保存（zod 検証付き）
  components/             FilterBar / StationSearch / MapPanel (Leaflet) /
                          RankingList / StationDetail / SnowPile（雪の山イラスト）
  App.tsx                 画面構成と状態（指標・絞り込み・選択地点）
```

設計上のポイント:

- **鮮度管理**: 気象庁の解析更新（1時間ごと）に合わせ、取得結果は10分間
  キャッシュ（TanStack Query）し、取得元へ負荷をかけません。「最新に更新」で
  手動再取得もできます。
- **失敗時の振る舞い**: 取得・検証が成功した時だけ保存します。失敗時は前回
  スナップショットが残り、観測時刻と失敗が画面に表示されます。欠測は `null` のまま
  扱い、0cm と区別します。
- **型安全**: 外部 JSON は zod スキーマで検証し、想定と違えば例外にして
  前回データ保持に倒します。
- **地図**: Leaflet + OpenStreetMap タイル。地図パネルは遅延読み込みし、
  初期表示を軽くしています。
- **セキュリティ**: CSP（接続先は気象庁、画像は OpenStreetMap タイルのみ許可）を
  設定し、地点名などの外部データは React のテキスト描画と Leaflet ツールチップの
  textContent 経由で表示して HTML として解釈させません。外部リンクは
  `rel="noopener noreferrer"`、取得は `credentials: "omit"` です。
  依存は lockfile で固定し、Dependabot で更新を監視します。

## 開発

前提: Node.js 20 以上。

```sh
npm install
npm run dev        # 開発サーバー
npm test           # パーサー・集計ロジックの単体テスト (vitest)
npm run typecheck  # 型チェック
npm run build      # 本番ビルド (dist/)
npm run preview    # ビルド結果の確認
```

## デプロイ

ビルド済みサイトは `gh-pages` ブランチに置いてあります。初回のみ、
リポジトリの Settings → Pages → Build and deployment で
Source を「Deploy from a branch」、Branch を `gh-pages` / `(root)` に設定してください。
以降は https://elur97.github.io/snowfall_show/ で公開されます。

更新時は `npm run build` の成果物（`dist/` の中身）を `gh-pages` ブランチへ
push し直してください。GitHub Actions で自動化する場合は、ワークフロー
（テスト → ビルド → `actions/deploy-pages`）を追加し、Source を
「GitHub Actions」に切り替える方法もあります。

`vite.config.ts` の `base: "./"` により、GitHub Pages のプロジェクトサイト
（`https://<user>.github.io/<repo>/`）以外のサブパス配信でもそのまま動きます。
静的ホスティング（Netlify / Vercel / Cloudflare Pages 等）に `dist/` を置くだけでも
公開できます。

## 既知の制約

- 積雪を観測していない地点（関東南部・沖縄など）は表示されません。
- 降雪量は「前◯時間」の累積値で、気象庁の解析時刻（毎時）時点の値です。
  秒単位のリアルタイム更新ではありません。
- 気象庁 JSON の形式変更や配信停止があった場合、データ更新が止まります
  （前回データの表示は継続します）。

## ライセンス

コードのライセンスは未設定です（All rights reserved）。
気象データの出典は気象庁、地図データは © OpenStreetMap contributors です。
