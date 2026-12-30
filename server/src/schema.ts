// Drizzle schema for this space.
//
// 積雪データは「最新のスナップショット1件」だけを保持する。
// 履歴は溜めず、取得のたびに snow_observations を丸ごと入れ替える。
// 取得に失敗した場合は refreshData が保存自体を行わないため、
// 前回スナップショットがそのまま残る（鮮度は snow_snapshot で示す）。

import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** 最新スナップショットのメタ情報。id=1 の1行だけを使う。 */
export const snowSnapshot = sqliteTable("snow_snapshot", {
  id: integer("id").primaryKey(),
  /** 気象庁の観測時刻（Asia/Tokyo、ISO 8601） */
  observedAt: text("observed_at").notNull(),
  /** このサーバーが取得・保存した時刻 */
  fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }).notNull(),
});

/**
 * 地点ごとの現在の観測値。
 * 欠測・非観測の要素は null（0 とは区別する）。
 */
export const snowObservations = sqliteTable("snow_observations", {
  /** アメダス地点番号（5桁） */
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  prefecture: text("prefecture").notNull(),
  /** 北海道の振興局名。それ以外は null */
  region: text("region"),
  municipality: text("municipality").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  altitudeM: real("altitude_m"),
  /** 積雪深 (cm) */
  depthCm: real("depth_cm"),
  /** 前3時間降雪量 (cm) */
  snowfall3hCm: real("snowfall_3h_cm"),
  /** 前6時間降雪量 (cm) */
  snowfall6hCm: real("snowfall_6h_cm"),
  /** 前24時間降雪量 (cm) */
  snowfall24hCm: real("snowfall_24h_cm"),
  /** 気温 (℃)。アメダス最新値から join する。取れなければ null */
  tempC: real("temp_c"),
});
