/**
 * 地図パネル。OpenStreetMap タイル（日本語地名）を Leaflet で表示し、
 * その上に観測値の円を重ねる。API キーは不要。
 *
 * 全国表示では都道府県ごとに集約（円の大きさ＝県内最大値、クリックで絞り込み）。
 * 都道府県・市町村で絞り込んだら地点ごとの円になる。
 * 絞り込みが変わると表示範囲をその範囲に合わせる。手動のパン・ズームも可能。
 */

import L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import {
  levelFor,
  levelsFor,
  metricValue,
  type SnowMetric,
  type SnowObservation,
} from "../domain/snow";

interface MapPanelProps {
  observations: SnowObservation[];
  metric: SnowMetric;
  selectedCode: string | null;
  onSelect: (code: string | null) => void;
  /** 全国表示で都道府県の円をクリックしたとき */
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

function toPlotPoints(
  observations: SnowObservation[],
  metric: SnowMetric,
  focus: MapPanelProps["focus"],
): PlotPoint[] {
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
}

/** 値 (cm) から円の半径 (px)。面積が値に比例するよう平方根を取る。 */
function radiusPx(valueCm: number, focus: MapPanelProps["focus"]): number {
  return (focus === "japan" ? 6 : 5) + Math.sqrt(Math.max(valueCm, 0)) * 1.7;
}

const JAPAN_BOUNDS = L.latLngBounds([30.5, 129], [45.8, 146.5]);

export function MapPanel({
  observations,
  metric,
  selectedCode,
  onSelect,
  onSelectPrefecture,
  focus,
}: MapPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  // クリックハンドラから最新の props を参照するための ref
  const handlersRef = useRef({ onSelect, onSelectPrefecture });
  handlersRef.current = { onSelect, onSelectPrefecture };

  const points = useMemo(
    () => toPlotPoints(observations, metric, focus),
    [observations, metric, focus],
  );

  // 地図の初期化（1回だけ）
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      scrollWheelZoom: false, // ページスクロールを邪魔しない。ズームはボタン/ピンチで
      attributionControl: true,
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);
    map.fitBounds(JAPAN_BOUNDS);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // 円の描画。points / 選択状態が変わるたびに張り替える。
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    for (const point of points) {
      const selected = point.selectCode !== null && point.selectCode === selectedCode;
      const marker = L.circleMarker([point.lat, point.lng], {
        radius: radiusPx(point.valueCm, focus) + (selected ? 3 : 0),
        color: selected ? "#111111" : "#ffffff",
        weight: selected ? 2.5 : 1.5,
        fillColor: levelFor(metric, point.valueCm).color,
        fillOpacity: 0.88,
      });
      const tooltipText = document.createElement("span");
      tooltipText.textContent =
        focus === "japan" && point.valueCm > 0
          ? `${point.label} ${point.valueCm}cm`
          : point.title;
      marker.bindTooltip(tooltipText,
        {
          permanent: focus === "japan" || selected,
          direction: "top",
          offset: [0, -radiusPx(point.valueCm, focus)],
          className: "snow-tooltip",
        },
      );
      marker.on("click", () => {
        if (point.selectPrefecture) handlersRef.current.onSelectPrefecture(point.selectPrefecture);
        else handlersRef.current.onSelect(point.selectCode);
      });
      marker.addTo(layer);
    }
  }, [points, metric, focus, selectedCode]);

  // 絞り込み範囲に合わせて表示範囲を移動する
  const focusKey = `${focus}:${points.map((point) => point.key).join(",")}`;
  const lastFocusKeyRef = useRef<string>("");
  useEffect(() => {
    const map = mapRef.current;
    if (!map || lastFocusKeyRef.current === focusKey) return;
    lastFocusKeyRef.current = focusKey;
    if (focus === "japan" || points.length === 0) {
      map.fitBounds(JAPAN_BOUNDS);
      return;
    }
    const bounds = L.latLngBounds(points.map((point) => [point.lat, point.lng] as [number, number]));
    map.fitBounds(bounds.pad(0.25), { maxZoom: focus === "municipality" ? 11 : 9 });
  }, [focusKey, focus, points]);

  return (
    <div>
      <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[#eef3f8]">
        <div
          ref={containerRef}
          className="h-[420px] w-full sm:h-[620px]"
          role="img"
          aria-label={
            focus === "japan"
              ? "都道府県ごとの最大値を円の大きさで示した地図"
              : "観測地点ごとの値を円の大きさで示した地図"
          }
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5" aria-label="凡例">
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
            ? "円は都道府県ごとの最大値。クリックでその県に絞り込み"
            : "円の大きさも値に比例。クリックで地点を選択"}
        </span>
      </div>
    </div>
  );
}
