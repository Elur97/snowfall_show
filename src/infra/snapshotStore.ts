/**
 * 前回取得したスナップショットのブラウザ内保存。
 *
 * 気象庁への取得に失敗しても前回データを表示し続けるためのもの。
 * 保存内容は zod で検証し、壊れていたら捨てる（表示を止めない）。
 */

import { z } from "zod";
import type { SnowSnapshotData } from "./jma";

const STORAGE_KEY = "snowfall-show:last-snapshot:v1";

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

const snapshotSchema = z.object({
  observedAt: z.string(),
  observations: z.array(observationSchema).min(1),
});

export function loadCachedSnapshot(): SnowSnapshotData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = snapshotSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveCachedSnapshot(snapshot: SnowSnapshotData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // 容量不足・プライベートモード等では保存を諦める。表示には影響しない。
  }
}
