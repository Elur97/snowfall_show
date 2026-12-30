# Data Plan

## Context provenance
- `各地の降雪量をリアルタイムでスクレイピングしてイラストに表示するアプリ` (verbatim request; 気象庁アメダスの積雪深・降雪量をサーバーで定期取得し、地図と雪の山イラストで表示)
- `エンジニア目線でもコードの品質が高い、可読性、保守性が高いものを。バックエンドも作りこんでね` (verbatim request; domain/infra/actions の層分離、zod による外部データ検証、純粋関数への単体テスト)
- `都道府県、市町村とかで絞りこめるプルダウンもあったらいいね` (verbatim request; 地点マスタから都道府県→市町村の連動プルダウン)
- `AIっぽいUIが本当に嫌いだから以下のサイトのUIを使って欲しい` + godly.website / neaticons.com 等11サイト (verbatim request; godly と neaticons を実見し、白地・黒インク・ピル型チップ・ヘアライン・高密度ラベルの方向性を採用。サイト自体の素材・文言はコピーしない)
- 承認済み提案: アメダス取得→正規化→保存→API の層分離、取得失敗時は前回データで表示継続し鮮度を明示、欠測を0と混同しない、積雪深/24時間降雪量の切替とランキング、パーサー・集計へのテスト。
- ユーザーは新潟県在住（standing context）。初期表示は全国、絞り込みで新潟にすぐ到達できる構成とし、勝手に新潟固定にはしない。

## Tested sources
### 気象庁「今後の雪」アメダス観測値 GeoJSON（積雪深・降雪量）
**Used by**: refreshSnow アクション（取得→正規化→DB保存）、getSnow 読み取り
**Test command**: `curl -s 'https://www.jma.go.jp/bosai/jmatile/data/snow/targetTimes.json'` の後、解析時刻（basetime==validtime）の `https://www.jma.go.jp/bosai/jmatile/data/snow/20261230130000/none/20261230130000/surf/amds_snowd/data.geojson?id=amds_snowd` 等を gzip 展開して解析（2026-12-30 22:43 JST 時点、basetime は UTC）
**Sample output**: amds_snowd は1286 feature中 remark=='8' が336地点（積雪観測地点）。最大は朱鞠内141cm、酸ケ湯135cm。amds_snowf24h は336地点、最大は湯沢46cm、津南40cm。properties: code / snowd|snowf24h（文字列cm）/ remark / nameJP / obstimeJST、geometry は [lng, lat]。
**Processing**: targetTimes から basetime==validtime かつ amds_snowd を含む最新エントリを選び、amds_snowd / amds_snowf03h / amds_snowf06h / amds_snowf24h の4要素を取得。remark!=='8'（32767=非観測）は除外し欠測として扱う。値は文字列→数値に変換し zod で検証。1時間ごとの更新に合わせ cron 毎時 + 開いた時に古ければ再取得。取得失敗時は refreshData 経由で前回スナップショットを保持し、観測時刻と失敗を画面に明示。

### 気象庁 アメダス地点マスタ（都道府県・市町村・標高）
**Used by**: ビルド時に生成する stationMaster モジュール（都道府県/市町村プルダウンと地点詳細の素）
**Test command**: `curl -sL -o ame_master.zip 'https://www.jma.go.jp/jma/kishou/know/amedas/ame_master.zip'` → ame_master_20261217.csv（CP932、1317行）を解析
**Sample output**: 列は 都府県振興局 / 観測所番号 / 観測所名 / 所在地 / 緯度経度 / 海面上の高さ 等。積雪336地点すべてがマスタに存在。所在地（例: 岩船郡粟島浦村字内浦、稚内市宗谷岬）から市町村を正規表現で抽出し、336地点すべてで妥当な市町村名が得られた。新潟県の積雪地点は17地点（湯沢町・津南町・魚沼市・上越市など）。
**Processing**: 積雪観測地点のみを抽出し、都府県振興局→都道府県名（北海道の振興局は北海道に集約し地域名は詳細に保持）、市町村、標高、緯度経度を生成済みTSモジュールとして同梱。生成元と生成日をコメントに明記し、再生成手順を残す。実行時に未知の地点コードが来たら GeoJSON の nameJP と座標で表示を継続する。

### 気象庁アメダス最新値（気温）
**Used by**: refreshSnow（地点詳細の気温表示）
**Test command**: `curl -s 'https://www.jma.go.jp/bosai/amedas/data/latest_time.txt'` → `2026-12-30T22:30:00+09:00`、`https://www.jma.go.jp/bosai/amedas/data/map/20261230223000.json`（1286地点、temp は [値, 品質フラグ]）
**Sample output**: 稚内 -8.1℃ など。map JSON に積雪要素は含まれないことを確認済み（積雪は上記 GeoJSON が正）。
**Processing**: 積雪地点コードで join し気温のみ利用。取得失敗時は気温なしで表示継続（積雪表示を止めない）。

## Long-term data behavior
- **Refresh policy**: cron 毎時 refreshSnow（気象庁の解析更新が1時間ごと）。開いた時も最終取得から65分超なら再取得を試み、失敗時は前回データを観測時刻付きで表示。
- **Growth**: スナップショットは最新1件のみ保持（地点×要素の現在値）。履歴は溜めない。
- **Ordering**: ランキングは選択中の指標（積雪深/24h/6h/3h降雪）の降順、同値は地点コード順で安定化。
- **Time semantics**: 観測時刻は気象庁の obstimeJST（Asia/Tokyo）をそのまま表示。basetime は UTC として解釈し JST に変換して鮮度判定に使う。

## Rejected approaches
- **Tried**: アメダス map JSON（bosai/amedas/data/map/*.json）から積雪を取る
  **Why rejected**: 実測で積雪要素が含まれていなかった。積雪は「今後の雪」GeoJSON が正規の取得経路。
- **Tried**: 手描きの日本地図イラスト上にピンを置く
  **Why rejected**: 地理データは Meta 地図（MapViewer、グレースケール＋比例円オーバーレイ）で正確に描き、イラスト表現は雪の山・雪だるまのSVG（高さがcmに比例）をランキングと地点詳細に置く。地図が描けない環境ではランキング表が代替表示になる。

## 追加（2026-12-30 地図表示の修正）
### Meta 静的地図画像（ベースマップ）
**Used by**: getBasemap アクション（サーバー取得→blobキャッシュ→自オリジン配信）
**Test command**: `bun /opt/muse/assets/artifacts/scripts/map_urls.mjs static` で生成したURLを curl し、全国（中心38,140 zoom5 560x700、115KB）と新潟（37.6,138.9 zoom8 640x520、161KB）のPNG取得を確認
**Processing**: 端末から地図タイルが読めず真っ白・真っ暗になる問題への対策。クライアントは画像上に Web Mercator 投影で円を重ねる。クレジットは画像に焼き込み（show_attribution=1）＋帰属リンクを表示。取得失敗時は画像なしの分布図として描く。
