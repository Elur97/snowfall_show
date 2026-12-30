/**
 * 地図パネル。ベースマップ画像はサーバー側で取得・キャッシュしたものを
 * アプリ自身から配る（端末から地図タイルが読めない環境でも表示できる）。
 * その上に Web Mercator 投影で観測地点の円を重ねる。
 * 画像が取れない場合は緯度経度グリッドの分布図として描く。
 *
 * 全国表示では都道府県ごとに集約（円の大きさ＝県内最大値、タップで絞り込み）。
 * 都道府県・市町村で絞り込んだら地点ごとの円になる。
 */

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import {
  levelFor,
  levelsFor,
  metricValue,
  type SnowMetric,
  type SnowObservation,
} from "../../../server/src/domain/snow";

interface MapPanelProps {
  observations: SnowObservation[];
  metric: SnowMetric;
  selectedCode: string | null;
  onSelect: (code: string | null) => void;
  /** 全国表示で都道府県の円をタップしたとき */
  onSelectPrefecture: (prefecture: string) => void;
  focus: "japan" | "prefecture" | "municipality";
}

interface PlotPoint {
  key: string;
  label: string;
  lat: number;
  lng: number;
  valueCm: number;
  title: string;
  selectCode: string | null;
  selectPrefecture: string | null;
}

interface MapView {
  centerLat: number;
  centerLng: number;
  zoom: number;
  width: number;
  height: number;
}

function aggregateByPrefecture(
  observations: SnowObservation[],
  metric: SnowMetric,
): PlotPoint[] {
  const byPrefecture = new Map<string, SnowObservation[]>();
  for (const observation of observations) {
    const group = byPrefecture.get(observation.prefecture) ?? [];
    group.push(observation);
    byPrefecture.set(observation.prefecture, group);
  }
  return [...byPrefecture.entries()].map(([prefecture, group]) => {
    const values = group
      .map((observation) => metricValue(observation, metric))
      .filter((value): value is number => value !== null);
    const maxValue = values.length > 0 ? Math.max(...values) : 0;
    const maxStation = group.find(
      (observation) => metricValue(observation, metric) === maxValue,
    );
    return {
      key: prefecture,
      label: prefecture.replace(/[都府県]$/, ""),
      lat: group.reduce((sum, observation) => sum + observation.lat, 0) / group.length,
      lng: group.reduce((sum, observation) => sum + observation.lng, 0) / group.length,
      valueCm: maxValue,
      title: `${prefecture} 最大 ${maxValue}cm${maxStation ? `（${maxStation.name}）` : ""}`,
      selectCode: null,
      selectPrefecture: prefecture,
    };
  });
}

const mercatorY = (lat: number) =>
  Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const latFromMercatorY = (y: number) =>
  ((2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180) / Math.PI;

/** 地点の広がりが収まる中心とズームを求める。 */
function fitView(points: PlotPoint[], focus: MapPanelProps["focus"]): MapView {
  if (focus === "japan" || points.length === 0) {
    return { centerLat: 38, centerLng: 140, zoom: 5, width: 560, height: 700 };
  }
  const width = 640;
  const height = 560;
  const lats = points.map((point) => point.lat);
  const lngs = points.map((point) => point.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const lngSpan = Math.max(maxLng - minLng, 0.25) * 1.35;
  const mercSpan = Math.max(mercatorY(maxLat) - mercatorY(minLat), 0.01) * 1.35;
  const zoomForLng = Math.log2((width * 360) / (lngSpan * 256));
  const zoomForLat = Math.log2((height * 2 * Math.PI) / (mercSpan * 256));
  const zoom = Math.max(6, Math.min(11, Math.floor(Math.min(zoomForLng, zoomForLat))));
  return {
    centerLat: latFromMercatorY((mercatorY(minLat) + mercatorY(maxLat)) / 2),
    centerLng: (minLng + maxLng) / 2,
    zoom,
    width,
    height,
  };
}

/** Web Mercator 投影で画像上のピクセル座標に変換する。 */
function project(view: MapView, lat: number, lng: number) {
  const worldSize = 256 * 2 ** view.zoom;
  return {
    x: view.width / 2 + ((lng - view.centerLng) / 360) * worldSize,
    y:
      view.height / 2 +
      ((mercatorY(view.centerLat) - mercatorY(lat)) / (2 * Math.PI)) * worldSize,
  };
}

export function MapPanel({
  observations,
  metric,
  selectedCode,
  onSelect,
  onSelectPrefecture,
  focus,
}: MapPanelProps) {
  const points: PlotPoint[] = useMemo(() => {
    if (focus === "japan") return aggregateByPrefecture(observations, metric);
    return observations.map((observation) => {
      const value = metricValue(observation, metric);
      return {
        key: observation.code,
        label: observation.name,
        lat: observation.lat,
        lng: observation.lng,
        valueCm: value ?? 0,
        title: `${observation.name}（${observation.prefecture}${observation.municipality}） ${value ?? "—"}cm`,
        selectCode: observation.code,
        selectPrefecture: null,
      };
    });
  }, [focus, observations, metric]);

  const view = useMemo(() => fitView(points, focus), [points, focus]);
  const basemap = useQuery({
    queryKey: ["basemap", view],
    queryFn: () => api.getBasemap(view),
    staleTime: Infinity,
  });
  const imageUrl = basemap.data?.imageUrl ?? null;

  const radius = (valueCm: number) =>
    (focus === "japan" ? 5 : 4) + Math.sqrt(Math.max(valueCm, 0)) * (focus === "japan" ? 1.7 : 1.5);

  return (
    <div>
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[#eef3f8]">
        <svg
          viewBox={`0 0 ${view.width} ${view.height}`}
          className="block h-auto w-full"
          role="img"
          aria-label={
            focus === "japan"
              ? "都道府県ごとの最大値を円の大きさで示した地図"
              : "観測地点ごとの値を円の大きさで示した地図"
          }
        >
          {imageUrl && (
            <image href={imageUrl} x={0} y={0} width={view.width} height={view.height} />
          )}
          {points.map((point) => {
            const { x, y } = project(view, point.lat, point.lng);
            if (x < -30 || x > view.width + 30 || y < -30 || y > view.height + 30) {
              return null;
            }
            const r = radius(point.valueCm);
            const selected = point.selectCode !== null && point.selectCode === selectedCode;
            return (
              <g
                key={point.key}
                role="button"
                tabIndex={0}
                aria-label={point.title}
                onClick={() =>
                  point.selectPrefecture
                    ? onSelectPrefecture(point.selectPrefecture)
                    : onSelect(point.selectCode)
                }
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  if (point.selectPrefecture) onSelectPrefecture(point.selectPrefecture);
                  else onSelect(point.selectCode);
                }}
                className="cursor-pointer outline-none"
              >
                <title>{point.title}</title>
                <circle cx={x} cy={y} r={Math.max(r + 8, 16)} fill="transparent" />
                <circle
                  cx={x}
                  cy={y}
                  r={selected ? r + 3 : r}
                  fill={levelFor(metric, point.valueCm).color}
                  fillOpacity={0.88}
                  stroke={selected ? "#111111" : "#ffffff"}
                  strokeWidth={selected ? 2.5 : 1.5}
                />
                {(focus === "japan" || selected) && (
                  <text
                    x={x}
                    y={y - r - 5}
                    textAnchor="middle"
                    fontSize={focus === "japan" ? 13 : 14}
                    fontWeight={selected ? 700 : 500}
                    fill="#1e293b"
                    stroke="#ffffff"
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {point.label}
                  </text>
                )}
                {focus === "japan" && point.valueCm > 0 && (
                  <text
                    x={x}
                    y={y + r + 14}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={600}
                    fill="#1e5eff"
                    stroke="#ffffff"
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {point.valueCm}cm
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {/* 凡例 */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5" aria-label="凡例">
          {levelsFor(metric).map((level) => (
            <span key={level.index} className="flex items-center gap-1.5 text-xs text-[var(--dim)]">
              <span
                className="inline-block rounded-full border border-white shadow-sm"
                style={{
                  width: 8 + level.index * 2.5,
                  height: 8 + level.index * 2.5,
                  background: level.color,
                }}
              />
              {level.label}
            </span>
          ))}
          <span className="text-xs text-[var(--dim)]">
            {focus === "japan"
              ? "円は都道府県ごとの最大値。タップでその県に絞り込み"
              : "円の大きさも値に比例。タップで地点を選択"}
          </span>
        </div>
        {imageUrl && (
          <a
            href="https://www.facebook.com/maps/attribution_terms"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-[var(--dim)] underline decoration-[var(--border)] underline-offset-2"
          >
            © OpenStreetMap contributors, Map Data Legal Notices
          </a>
        )}
      </div>
    </div>
  );
}
