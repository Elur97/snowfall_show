/**
 * 気象庁サイトの公開JSONから積雪観測値を取るインフラ層。
 *
 * 取得経路（2026-12-30 実測で確認）:
 * - 積雪深・降雪量: 「今後の雪」のアメダス観測値 GeoJSON。
 *   targetTimes.json で解析時刻（basetime == validtime）を特定し、
 *   amds_snowd / amds_snowf03h / amds_snowf06h / amds_snowf24h を取得する。
 *   remark が "8" の地点だけが有効な観測値（"32767" は非観測）。
 * - 気温: アメダス最新値 map JSON（積雪要素は含まれない）。
 *
 * 外部形式は zod で検証し、想定と違えば例外にして
 * 呼び出し側（refreshData）に前回データ保持を任せる。
 * パース関数は純粋関数として分離し、単体テストの対象にする。
 */

import { z } from "zod";
import type { SnowObservation } from "../domain/snow";
import { stationMaster } from "./stationMaster";

const JMA_BASE = "https://www.jma.go.jp/bosai";

/** 取得する積雪要素。GeoJSON の properties キーは amds_ を除いた名前。 */
const SNOW_ELEMENTS = {
  depth: "amds_snowd",
  snowfall3h: "amds_snowf03h",
  snowfall6h: "amds_snowf06h",
  snowfall24h: "amds_snowf24h",
} as const;

type SnowElementKey = keyof typeof SNOW_ELEMENTS;

export interface SnowSnapshotData {
  /** 観測時刻（Asia/Tokyo、ISO 8601） */
  observedAt: string;
  observations: SnowObservation[];
}

/* ------------------------------------------------------------------ */
/* 純粋なパース関数（テスト対象）                                       */
/* ------------------------------------------------------------------ */

const targetTimesSchema = z.array(
  z.looseObject({
    basetime: z.string(),
    validtime: z.string(),
    elements: z.array(z.string()),
  }),
);

/**
 * targetTimes から最新の解析時刻エントリを選ぶ。
 * 解析（実況）は basetime == validtime で、amds_snowd を含むもの。
 * 先頭は予報なので、条件で絞って basetime 最大のものを取る。
 */
export function pickAnalysisTime(payload: unknown): string {
  const entries = targetTimesSchema.parse(payload);
  const analysis = entries
    .filter((entry) => entry.basetime === entry.validtime)
    .filter((entry) => entry.elements.includes(SNOW_ELEMENTS.depth))
    .sort((a, b) => b.basetime.localeCompare(a.basetime));
  const latest = analysis[0];
  if (!latest) {
    throw new Error("気象庁の積雪データに解析時刻のエントリがありません");
  }
  return latest.basetime;
}

const snowGeoJsonSchema = z.looseObject({
  features: z.array(
    z.looseObject({
      geometry: z.looseObject({
        coordinates: z.tuple([z.number(), z.number()]),
      }),
      properties: z.looseObject({
        code: z.string(),
        remark: z.string(),
        nameJP: z.string(),
        obstimeJST: z.string(),
      }),
    }),
  ),
});

export interface SnowElementValues {
  /** 地点コード -> 値 (cm)。remark が有効な地点のみ */
  values: Map<string, number>;
  /** 地点コード -> 地点名（マスタにない地点のフォールバック用） */
  names: Map<string, string>;
  /** 地点コード -> [lng, lat] */
  coordinates: Map<string, [number, number]>;
  /** 観測時刻 "2026/12/30 22:00"（JST） */
  obstimeJst: string | null;
}

/** 積雪要素1つ分の GeoJSON を地点コード引きの Map に正規化する。 */
export function parseSnowGeoJson(payload: unknown, element: string): SnowElementValues {
  const valueKey = element.replace(/^amds_/, "");
  const parsed = snowGeoJsonSchema.parse(payload);
  const values = new Map<string, number>();
  const names = new Map<string, string>();
  const coordinates = new Map<string, [number, number]>();
  let obstimeJst: string | null = null;

  for (const feature of parsed.features) {
    const { code, remark, nameJP, obstimeJST } = feature.properties;
    names.set(code, nameJP);
    coordinates.set(code, feature.geometry.coordinates);
    // remark "8" 以外は非観測・欠測。値を 0 と混同しないよう入れない。
    if (remark !== "8") continue;
    const raw = (feature.properties as Record<string, unknown>)[valueKey];
    const value = typeof raw === "string" ? Number(raw) : NaN;
    if (!Number.isFinite(value)) continue;
    values.set(code, value);
    obstimeJst ??= obstimeJST;
  }
  return { values, names, coordinates, obstimeJst };
}

const tempMapSchema = z.record(
  z.string(),
  z.looseObject({
    temp: z.tuple([z.number().nullable(), z.number()]).optional(),
  }),
);

/** アメダス最新値 map JSON から気温だけを地点コード引きで取り出す。品質フラグ 0 のみ有効。 */
export function parseTempMap(payload: unknown): Map<string, number> {
  const parsed = tempMapSchema.parse(payload);
  const temps = new Map<string, number>();
  for (const [code, entry] of Object.entries(parsed)) {
    const temp = entry.temp;
    if (!temp) continue;
    const [value, qualityFlag] = temp;
    if (value === null || qualityFlag !== 0) continue;
    temps.set(code, value);
  }
  return temps;
}

/** "2026/12/30 22:00" (JST) を ISO 8601 に変換する。 */
export function obstimeToIso(obstimeJst: string): string {
  const match = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(obstimeJst);
  if (!match) {
    throw new Error(`観測時刻の形式が想定と違います: ${obstimeJst}`);
  }
  const [, year, month, day, hour, minute] = match;
  return `${year}-${month}-${day}T${hour}:${minute}:00+09:00`;
}

/**
 * 要素ごとの値を地点マスタと join して観測値一覧にする。
 * 積雪深が取れた地点を母集合とし、降雪量・気温は欠けても null で残す。
 * マスタにない地点は GeoJSON の名前・座標で表示を継続する。
 */
export function mergeObservations(
  elements: Record<SnowElementKey, SnowElementValues>,
  temps: Map<string, number>,
): SnowObservation[] {
  const observations: SnowObservation[] = [];
  for (const [code, depthCm] of elements.depth.values) {
    const master = stationMaster(code);
    const coordinate = elements.depth.coordinates.get(code);
    observations.push({
      code,
      name: master?.name ?? elements.depth.names.get(code) ?? code,
      prefecture: master?.prefecture ?? "その他",
      region: master?.region ?? null,
      municipality: master?.municipality ?? elements.depth.names.get(code) ?? code,
      lat: master?.lat ?? coordinate?.[1] ?? 0,
      lng: master?.lng ?? coordinate?.[0] ?? 0,
      altitudeM: master?.altitudeM ?? null,
      depthCm,
      snowfall3hCm: elements.snowfall3h.values.get(code) ?? null,
      snowfall6hCm: elements.snowfall6h.values.get(code) ?? null,
      snowfall24hCm: elements.snowfall24h.values.get(code) ?? null,
      tempC: temps.get(code) ?? null,
    });
  }
  return observations.sort((a, b) => a.code.localeCompare(b.code));
}

/* ------------------------------------------------------------------ */
/* 取得（ネットワーク）                                                 */
/* ------------------------------------------------------------------ */

async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    signal,
    headers: { accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`気象庁データの取得に失敗しました (HTTP ${response.status})`);
  }
  return response.json();
}

function snowElementUrl(baseTime: string, element: string): string {
  return `${JMA_BASE}/jmatile/data/snow/${baseTime}/none/${baseTime}/surf/${element}/data.geojson?id=${element}`;
}

/** 気温は補助情報。失敗しても積雪表示を止めないよう空 Map を返す。 */
async function fetchTemps(signal: AbortSignal): Promise<Map<string, number>> {
  try {
    const latestResponse = await fetch(`${JMA_BASE}/amedas/data/latest_time.txt`, { signal });
    if (!latestResponse.ok) return new Map();
    const latestIso = (await latestResponse.text()).trim();
    const stamp = latestIso.replace(/[-:T]/g, "").slice(0, 14);
    if (!/^\d{14}$/.test(stamp)) return new Map();
    const payload = await fetchJson(`${JMA_BASE}/amedas/data/map/${stamp}.json`, signal);
    return parseTempMap(payload);
  } catch {
    return new Map();
  }
}

/** 気象庁から現在の積雪スナップショットを取得・正規化する。 */
export async function fetchSnowSnapshot(signal: AbortSignal): Promise<SnowSnapshotData> {
  const targetTimes = await fetchJson(`${JMA_BASE}/jmatile/data/snow/targetTimes.json`, signal);
  const baseTime = pickAnalysisTime(targetTimes);

  const elementKeys = Object.keys(SNOW_ELEMENTS) as SnowElementKey[];
  const [elementResults, temps] = await Promise.all([
    Promise.all(
      elementKeys.map(async (key) => {
        const element = SNOW_ELEMENTS[key];
        const payload = await fetchJson(snowElementUrl(baseTime, element), signal);
        return [key, parseSnowGeoJson(payload, element)] as const;
      }),
    ),
    fetchTemps(signal),
  ]);

  const elements = Object.fromEntries(elementResults) as Record<
    SnowElementKey,
    SnowElementValues
  >;
  const observations = mergeObservations(elements, temps);
  if (observations.length === 0) {
    throw new Error("気象庁の積雪データに有効な観測地点がありませんでした");
  }
  const obstimeJst = elements.depth.obstimeJst;
  if (!obstimeJst) {
    throw new Error("気象庁の積雪データに観測時刻がありませんでした");
  }
  return { observedAt: obstimeToIso(obstimeJst), observations };
}
