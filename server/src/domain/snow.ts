/**
 * 積雪ドメインの純粋な型と計算。
 *
 * 外部データの取得（infra）や保存（actions）には依存しない。
 * クライアントも表示用にこのモジュールを共有する（依存は型と定数のみ）。
 */

/** 地点ごとの現在の観測値。欠測・非観測の要素は null（0 と区別する）。 */
export interface SnowObservation {
  code: string;
  name: string;
  prefecture: string;
  region: string | null;
  municipality: string;
  lat: number;
  lng: number;
  /** 標高 (m)。マスタにない地点は null */
  altitudeM: number | null;
  depthCm: number | null;
  snowfall3hCm: number | null;
  snowfall6hCm: number | null;
  snowfall24hCm: number | null;
  tempC: number | null;
}

/** 画面で切り替える指標。 */
export type SnowMetric = "depth" | "snowfall24h" | "snowfall6h" | "snowfall3h";

export const SNOW_METRICS: readonly {
  id: SnowMetric;
  label: string;
  shortLabel: string;
}[] = [
  { id: "depth", label: "積雪深", shortLabel: "積雪" },
  { id: "snowfall24h", label: "24時間降雪量", shortLabel: "24h降雪" },
  { id: "snowfall6h", label: "6時間降雪量", shortLabel: "6h降雪" },
  { id: "snowfall3h", label: "3時間降雪量", shortLabel: "3h降雪" },
];

export function metricValue(observation: SnowObservation, metric: SnowMetric): number | null {
  switch (metric) {
    case "depth":
      return observation.depthCm;
    case "snowfall24h":
      return observation.snowfall24hCm;
    case "snowfall6h":
      return observation.snowfall6hCm;
    case "snowfall3h":
      return observation.snowfall3hCm;
  }
}

/**
 * 指標ごとの段階しきい値 (cm)。先頭は 0（雪なし）で、
 * 以降はその値以上で次の段階に入る。
 */
const LEVEL_THRESHOLDS: Record<SnowMetric, readonly number[]> = {
  depth: [0, 1, 10, 30, 60, 100],
  snowfall24h: [0, 1, 5, 10, 20, 30],
  snowfall6h: [0, 1, 3, 5, 10, 15],
  snowfall3h: [0, 1, 2, 4, 7, 10],
};

/** 段階の色。白に近い淡い青から深い青への単色系グラデーション（凡例と地図で共用）。 */
export const LEVEL_COLORS: readonly string[] = [
  "#d7dee9",
  "#a8c4f5",
  "#6f9bf0",
  "#3b74e8",
  "#1e5eff",
  "#0b2a6b",
];

export interface SnowLevel {
  /** 0..5 */
  index: number;
  color: string;
  /** 凡例用ラベル。例: "30cm以上" */
  label: string;
}

export function levelFor(metric: SnowMetric, valueCm: number): SnowLevel {
  const thresholds = LEVEL_THRESHOLDS[metric];
  let index = 0;
  for (let i = 0; i < thresholds.length; i += 1) {
    if (valueCm >= (thresholds[i] ?? 0)) index = i;
  }
  return {
    index,
    color: LEVEL_COLORS[index] ?? LEVEL_COLORS[0] ?? "#d7dee9",
    label: index === 0 ? "0cm" : `${thresholds[index]}cm以上`,
  };
}

/** 凡例に出す全段階（下限の小さい順）。 */
export function levelsFor(metric: SnowMetric): SnowLevel[] {
  return LEVEL_THRESHOLDS[metric].map((threshold) => levelFor(metric, threshold));
}

export interface SnowFilter {
  prefecture: string | null;
  municipality: string | null;
}

export function filterObservations(
  observations: readonly SnowObservation[],
  filter: SnowFilter,
): SnowObservation[] {
  return observations.filter(
    (observation) =>
      (filter.prefecture === null || observation.prefecture === filter.prefecture) &&
      (filter.municipality === null || observation.municipality === filter.municipality),
  );
}

/**
 * 指標の降順ランキング。欠測（null）は除く。
 * 同値は地点コード順で安定させる。
 */
export function rankObservations(
  observations: readonly SnowObservation[],
  metric: SnowMetric,
): SnowObservation[] {
  return observations
    .filter((observation) => metricValue(observation, metric) !== null)
    .sort((a, b) => {
      const diff = (metricValue(b, metric) ?? 0) - (metricValue(a, metric) ?? 0);
      return diff !== 0 ? diff : a.code.localeCompare(b.code);
    });
}

export interface SnowSummary {
  /** 対象地点数 */
  stationCount: number;
  /** 指標が 1cm 以上の地点数 */
  snowyCount: number;
  /** 最大の地点。対象がなければ null */
  max: SnowObservation | null;
  maxValueCm: number | null;
}

export function summarize(
  observations: readonly SnowObservation[],
  metric: SnowMetric,
): SnowSummary {
  const ranked = rankObservations(observations, metric);
  const max = ranked[0] ?? null;
  return {
    stationCount: observations.length,
    snowyCount: ranked.filter((observation) => (metricValue(observation, metric) ?? 0) >= 1)
      .length,
    max,
    maxValueCm: max ? metricValue(max, metric) : null,
  };
}

/** 都道府県プルダウン用: 観測地点が存在する都道府県を出現順（北→南のマスタ順）で返す。 */
export function prefecturesOf(observations: readonly SnowObservation[]): string[] {
  return [...new Set(observations.map((observation) => observation.prefecture))];
}

/** 市町村プルダウン用: 指定都道府県内の市町村を五十音ではなく地点コード順の出現順で返す。 */
export function municipalitiesOf(
  observations: readonly SnowObservation[],
  prefecture: string,
): string[] {
  return [
    ...new Set(
      observations
        .filter((observation) => observation.prefecture === prefecture)
        .map((observation) => observation.municipality),
    ),
  ];
}
