/**
 * 地図パネル。国土地理院の地理院タイル（標準地図）を Leaflet で表示し、
 * その上に観測値の円を重ねる。API キーは不要。
 * ウェブサイト上でリアルタイムに読み込む利用は出典明示のみで申請不要
 * （出典表記は地図右下のアトリビューションに表示）。
 *
 * 全国表示では都道府県ごとに集約（円の大きさ＝県内最大値、クリックで絞り込み）。
 * 都道府県・市町村で絞り込んだら地点ごとの円になる。
 * 絞り込みが変わると表示範囲をその範囲に合わせる。手動のパン・ズームも可能。
 */

import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  levelFor,
  levelsFor,
  metricValue,
  type SnowMetric,
  type SnowObservation,
} from "../domain/snow";
import { nearestPointWithin } from "./mapTap";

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
  if (valueCm <= 0) return focus === "japan" ? 3 : 4;
  const radius =
    focus === "japan"
      ? 3.5 + Math.sqrt(valueCm) * 0.95
      : 5 + Math.sqrt(valueCm) * 1.25;
  return Math.min(radius, focus === "japan" ? 16 : 26);
}

/** 見た目の円より広い、指で押しやすい当たり判定の半径 (px)。直径48px。 */
const TAP_RADIUS_PX = 24;
/** 円の少し外側を押しても、最も近い地点を選べる距離 (px)。 */
const NEAREST_TAP_DISTANCE_PX = 34;

/** ラベルのおおよその幅 (px)。全角は約12.5px、半角は約7pxとして見積もる。 */
function labelWidthPx(text: string): number {
  let width = 22; // 左右パディングと枠の余白
  for (const char of text) {
    width += char.charCodeAt(0) > 0xff ? 12.5 : 7;
  }
  return width;
}

/**
 * 常時表示するラベルを選ぶ。値の大きい順に置いていき、
 * 既に置いたラベルと重なるものは出さない（ホバー/タップでは出る）。
 * 0cm は常時表示の対象外。選択中の地点だけは必ず出す。
 */
function choosePermanentLabels(
  points: PlotPoint[],
  focus: MapPanelProps["focus"],
  selectedCode: string | null,
  map: L.Map,
): Set<string> {
  const cap = focus === "japan" ? 14 : focus === "prefecture" ? 24 : points.length;
  const candidates = points
    .filter(
      (point) =>
        point.valueCm > 0 ||
        (point.selectCode !== null && point.selectCode === selectedCode),
    )
    .sort((a, b) => {
      const aSelected = a.selectCode !== null && a.selectCode === selectedCode;
      const bSelected = b.selectCode !== null && b.selectCode === selectedCode;
      if (aSelected !== bSelected) return aSelected ? -1 : 1;
      return b.valueCm - a.valueCm;
    });
  const placed: { left: number; right: number; top: number; bottom: number }[] = [];
  const chosen = new Set<string>();
  for (const point of candidates) {
    if (chosen.size >= cap) break;
    const text =
      focus === "japan" ? `${point.label} ${point.valueCm}cm` : point.label;
    const center = map.latLngToContainerPoint([point.lat, point.lng]);
    const width = labelWidthPx(text);
    const box = {
      left: center.x - width / 2 - 3,
      right: center.x + width / 2 + 3,
      top: center.y - radiusPx(point.valueCm, focus) - 36,
      bottom: center.y - radiusPx(point.valueCm, focus) - 2,
    };
    const overlaps = placed.some(
      (other) =>
        box.left < other.right &&
        box.right > other.left &&
        box.top < other.bottom &&
        box.bottom > other.top,
    );
    if (overlaps) continue;
    placed.push(box);
    chosen.add(point.key);
  }
  return chosen;
}

const JAPAN_BOUNDS = L.latLngBounds([30.5, 129], [45.8, 146.5]);
/** パンできる範囲。日本列島の周辺までに制限し、国外へはスクロールできない。 */
const PAN_BOUNDS = L.latLngBounds([30.0, 128.8], [46.0, 146.8]);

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
  // ズームが変わるとラベルの重なり具合が変わるので描き直す
  const [zoom, setZoom] = useState<number | null>(null);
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
      maxBounds: PAN_BOUNDS,
      maxBoundsViscosity: 1, // 範囲の外へは引っ張れない
      worldCopyJump: false,
      minZoom: 5,
      maxZoom: 14,
    });
    L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", {
      minZoom: 5,
      maxZoom: 14,
      bounds: PAN_BOUNDS,
      noWrap: true,
      attribution:
        '出典: <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener noreferrer">国土地理院（地理院タイル）</a>',
    }).addTo(map);
    map.fitBounds(JAPAN_BOUNDS);
    // 全国が収まる倍率より引けないようにする（国外が大きく映るのを防ぐ）
    map.setMinZoom(map.getZoom());
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setZoom(map.getZoom());
    map.on("zoomend", () => setZoom(map.getZoom()));
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // 円の描画。points / 選択状態 / ズームが変わるたびに張り替える。
  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();
    const permanentLabels = choosePermanentLabels(points, focus, selectedCode, map);
    const selectPoint = (point: PlotPoint) => {
      if (point.selectPrefecture) handlersRef.current.onSelectPrefecture(point.selectPrefecture);
      else handlersRef.current.onSelect(point.selectCode);
    };
    const selectNearest = (tap: L.Point, fallback?: PlotPoint) => {
      const candidates = points.map((point) => {
        const center = map.latLngToContainerPoint([point.lat, point.lng]);
        return { point, x: center.x, y: center.y };
      });
      const nearest = nearestPointWithin(candidates, tap, NEAREST_TAP_DISTANCE_PX);
      if (nearest) selectPoint(nearest);
      else if (fallback) selectPoint(fallback);
    };
    const onMapClick = (event: L.LeafletMouseEvent) => {
      // 円・ラベルのクリックは各要素側で処理する。ここでは、その少し外側を
      // 押した場合だけ最も近い地点を拾う（二重選択を避ける）。
      const target = event.originalEvent.target;
      if (
        target instanceof Element &&
        target.closest(".snow-hit-area, .snow-tooltip")
      ) {
        return;
      }
      selectNearest(event.containerPoint);
    };
    map.on("click", onMapClick);

    // 大きい円が小さい円を隠さないよう、値の小さい順に描く
    const sorted = [...points].sort((a, b) => a.valueCm - b.valueCm);
    for (const point of sorted) {
      const selected = point.selectCode !== null && point.selectCode === selectedCode;
      const visualRadius = radiusPx(point.valueCm, focus) + (selected ? 3 : 0);
      const permanent = permanentLabels.has(point.key);

      // 見た目より広い透明な当たり判定。常時表示されない県・地点にも
      // 必ず付くので、名前が出ていない場所もタップで選べる。
      const hitArea = L.circleMarker([point.lat, point.lng], {
        radius: Math.max(TAP_RADIUS_PX, visualRadius),
        stroke: false,
        fillColor: "#ffffff",
        fillOpacity: 0.001,
        bubblingMouseEvents: true,
        className: "snow-hit-area",
      });
      const tooltipText = document.createElement("span");
      tooltipText.textContent = permanent
        ? focus === "japan"
          ? `${point.label} ${point.valueCm}cm`
          : point.label
        : point.title;
      hitArea.bindTooltip(tooltipText, {
        permanent,
        // 常時表示の地名ラベル自体もタップできるようにする
        interactive: permanent,
        direction: "top",
        offset: [0, -radiusPx(point.valueCm, focus)],
        className: permanent
          ? "snow-tooltip snow-tooltip--permanent"
          : "snow-tooltip",
      });
      hitArea.on("click", (event: L.LeafletMouseEvent) => {
        // 当たり判定が重なる密集地でも、中心が最も近い地点を選ぶ
        selectNearest(event.containerPoint, point);
      });
      hitArea.addTo(layer);
      hitArea.getElement()?.setAttribute("data-point-key", point.key);
      if (permanent) {
        hitArea.getTooltip()?.on("click", () => selectPoint(point));
      }

      const marker = L.circleMarker([point.lat, point.lng], {
        radius: visualRadius,
        color: selected ? "#111111" : "#ffffff",
        weight: selected ? 2.5 : 1.5,
        fillColor: levelFor(metric, point.valueCm).color,
        fillOpacity: point.valueCm > 0 ? 0.82 : 0.35,
        interactive: false,
        className: "snow-circle",
      });
      marker.addTo(layer);
    }

    return () => {
      map.off("click", onMapClick);
    };
  }, [points, metric, focus, selectedCode, zoom]);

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
            ? "円は都道府県ごとの最大値。大きい県だけ名前を表示。円や名前をタップでその県に絞り込み"
            : "円の大きさも値に比例。大きい地点だけ名前を表示。円や名前をタップで地点を選択"}
        </span>
      </div>
    </div>
  );
}
