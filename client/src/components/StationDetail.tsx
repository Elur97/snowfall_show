/**
 * 選択地点の詳細。neaticons.com のような黒パネルに、
 * 大きな数字と雪の山イラストを白で描く。
 */

import {
  metricValue,
  SNOW_METRICS,
  type SnowMetric,
  type SnowObservation,
} from "../../../server/src/domain/snow";
import { SnowPile } from "./SnowPile";

interface StationDetailProps {
  observation: SnowObservation;
  metric: SnowMetric;
}

function formatValue(value: number | null, unit: string): string {
  return value === null ? "—" : `${value}${unit}`;
}

export function StationDetail({ observation, metric }: StationDetailProps) {
  const value = metricValue(observation, metric);
  const metricLabel = SNOW_METRICS.find((item) => item.id === metric)?.label ?? "";

  const subMetrics: { label: string; text: string }[] = [
    { label: "積雪深", text: formatValue(observation.depthCm, "cm") },
    { label: "24時間降雪", text: formatValue(observation.snowfall24hCm, "cm") },
    { label: "6時間降雪", text: formatValue(observation.snowfall6hCm, "cm") },
    { label: "3時間降雪", text: formatValue(observation.snowfall3hCm, "cm") },
    { label: "気温", text: formatValue(observation.tempC, "℃") },
    {
      label: "標高",
      text: observation.altitudeM === null ? "—" : `${observation.altitudeM}m`,
    },
  ];

  return (
    <section
      aria-label={`${observation.name}の詳細`}
      className="rounded-3xl bg-[var(--ink-panel)] p-5 text-[var(--on-ink-panel)]"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs text-white/50">
            {observation.prefecture}
            {observation.region ? ` ${observation.region}` : ""}・{observation.municipality}
          </p>
          <h2 className="mt-0.5 text-2xl font-semibold tracking-tight">{observation.name}</h2>
        </div>
        <div className="text-right">
          <p className="text-xs text-white/50">{metricLabel}</p>
          <p className="text-5xl font-semibold tabular-nums tracking-tight">
            {value ?? "—"}
            <span className="ml-1 text-base font-medium text-white/50">cm</span>
          </p>
        </div>
      </div>

      <SnowPile valueCm={value ?? 0} onDark className="mt-2 w-full" />

      <dl className="mt-4 grid grid-cols-3 gap-x-4 gap-y-3 border-t border-white/10 pt-4">
        {subMetrics.map((item) => (
          <div key={item.label}>
            <dt className="text-[11px] text-white/50">{item.label}</dt>
            <dd className="text-base font-medium tabular-nums">{item.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
