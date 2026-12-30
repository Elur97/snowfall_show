/**
 * アクション層。ドメイン計算は domain/、外部取得は infra/ に分離し、
 * ここは「取得 → 保存 → 読み取り」の配線だけを担う。
 *
 * 鮮度の方針:
 * - 気象庁の積雪解析は1時間ごと更新。cron（毎時）と、開いた時の
 *   古さチェック（65分超）の両方から refreshSnow 相当の取得を走らせる。
 * - 取得・検証に失敗したら refreshData が保存を行わないため、
 *   前回スナップショットが残り、失敗は status に記録されて画面に出る。
 */

import {
  defineAction,
  refreshData,
  refreshStatus,
  refreshStatusSchema,
  z,
  type ActionsModule,
  type Ctx,
} from "@hatch/space-sdk";
import { asc } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import { fetchSnowSnapshot, type SnowSnapshotData } from "./infra/jma";
import { PREFECTURES } from "./infra/stationMaster";
import { basemapCacheKey, fetchBasemapImage } from "./infra/basemap";

const REFRESH_KEY = "snow";
/** これより古いスナップショットは開いた時に再取得を試みる */
const STALE_AFTER_MS = 65 * 60 * 1000;
/** 直近に失敗していたら、開くたびに再試行しない */
const RETRY_COOLDOWN_MS = 10 * 60 * 1000;

const observationSchema = z.object({
  code: z.string(),
  name: z.string(),
  prefecture: z.string(),
  region: z.string().nullable(),
  municipality: z.string(),
  lat: z.number(),
  lng: z.number(),
  altitudeM: z.number().nullable(),
  depthCm: z.number().nullable(),
  snowfall3hCm: z.number().nullable(),
  snowfall6hCm: z.number().nullable(),
  snowfall24hCm: z.number().nullable(),
  tempC: z.number().nullable(),
});

async function saveSnapshot(ctx: Ctx, data: SnowSnapshotData): Promise<void> {
  const db = ctx.db<typeof schema>();
  const statements: BatchItem<"sqlite">[] = [
    db.delete(schema.snowObservations),
    db
      .insert(schema.snowSnapshot)
      .values({ id: 1, observedAt: data.observedAt, fetchedAt: new Date() })
      .onConflictDoUpdate({
        target: schema.snowSnapshot.id,
        set: { observedAt: data.observedAt, fetchedAt: new Date() },
      }),
    db.insert(schema.snowObservations).values(data.observations),
  ];
  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);
}

/** 気象庁から取得して保存する。失敗時は前回データを保持したまま例外を投げる。 */
async function refreshSnowData(ctx: Ctx) {
  return refreshData(ctx, REFRESH_KEY, {
    label: "積雪データ",
    fetch: (signal) => fetchSnowSnapshot(signal),
    save: (data) => saveSnapshot(ctx, data),
  });
}

async function readSnapshot(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const [snapshot] = await db.select().from(schema.snowSnapshot).limit(1);
  const observations = await db
    .select()
    .from(schema.snowObservations)
    .orderBy(asc(schema.snowObservations.code));
  return { snapshot: snapshot ?? null, observations };
}

export const Actions = {
  getSnow: defineAction({
    description:
      "全国の積雪観測地点の最新スナップショット（積雪深・3/6/24時間降雪量・気温、都道府県・市町村付き）と観測時刻、取得状態を返す。データが古ければ気象庁から再取得を試み、失敗時は前回データを返す。",
    request: z.object({}),
    response: z.object({
      observations: z.array(observationSchema),
      /** 観測時刻（ISO 8601）。未取得なら null */
      observedAt: z.string().nullable(),
      /** 都道府県プルダウンの候補（積雪観測地点がある都道府県） */
      prefectures: z.array(z.string()),
      status: refreshStatusSchema,
    }),
    async handler(ctx) {
      let { snapshot, observations } = await readSnapshot(ctx);
      const isStale =
        snapshot === null || Date.now() - snapshot.fetchedAt.getTime() > STALE_AFTER_MS;
      if (isStale) {
        const status = await refreshStatus(ctx, REFRESH_KEY);
        const attemptedRecently =
          status.attemptedAt !== null &&
          Date.now() - new Date(status.attemptedAt).getTime() < RETRY_COOLDOWN_MS;
        if (!attemptedRecently) {
          await refreshSnowData(ctx).catch(() => undefined);
          ({ snapshot, observations } = await readSnapshot(ctx));
        }
      }
      return {
        observations,
        observedAt: snapshot?.observedAt ?? null,
        prefectures: [...PREFECTURES],
        status: await refreshStatus(ctx, REFRESH_KEY),
      };
    },
  }),

  refreshSnow: defineAction({
    description:
      "気象庁から最新の積雪深・降雪量を今すぐ取得して保存する。失敗した場合は前回データを保持し、失敗理由を status に記録する。",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx) {
      const status = await refreshSnowData(ctx).catch(() =>
        refreshStatus(ctx, REFRESH_KEY),
      );
      ctx.invalidateQueries();
      return { status };
    },
  }),

  getBasemap: defineAction({
    description:
      "指定した中心・ズーム・サイズのベースマップ画像を返す。サーバー側で取得してキャッシュするので、端末から地図タイルが読めない環境でも表示できる。取得に失敗したら imageUrl は null。",
    request: z.object({
      centerLat: z.number().min(20).max(50),
      centerLng: z.number().min(120).max(155),
      zoom: z.number().int().min(4).max(12),
      width: z.number().int().min(200).max(900),
      height: z.number().int().min(200).max(900),
    }),
    response: z.object({ imageUrl: z.string().nullable() }),
    async handler(ctx, args) {
      const key = basemapCacheKey(args);
      try {
        const cached = await ctx.blobs.head(key);
        if (!cached) {
          const image = await fetchBasemapImage(args);
          await ctx.blobs.put(key, image, { contentType: "image/png" });
        }
        return { imageUrl: await ctx.blobs.getUrl(key) };
      } catch {
        // 地図が取れなくても分布図として表示できるよう null を返す
        return { imageUrl: null };
      }
    },
  }),
} satisfies ActionsModule;
