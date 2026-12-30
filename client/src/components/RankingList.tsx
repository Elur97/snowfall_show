/**
 * ランキング表。ヘアライン罫の行に、値に比例する細いバーを添える。
 * 地図が描けない環境ではこれがデータの代替表示になる。
 */

import { useState } from "react";
import {
  levelFor,
  metricValue,
  type SnowMetric,
  type SnowObservation,
} from "../../../server/src/domain/snow";

interface RankingListProps {
  /** 指標の降順に並んだ観測値 */
  ranked: SnowObservation[];
  metric: SnowMetric;
  metricLabel: string;
  selectedCode: string | null;
  onSelect: (code: string) => void;
}

const INITIAL_COUNT = 30;

export function RankingList({
  ranked,
  metric,
  metricLabel,
  selectedCode,
  onSelect,
}: RankingListProps) {
  const top = ranked[0];
  const maxValue = top ? (metricValue(top, metric) ?? 0) : 0;
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? ranked : ranked.slice(0, INITIAL_COUNT);

  if (ranked.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-[var(--dim)]">
        この範囲には観測地点がありません。
      </p>
    );
  }

  return (
    <div>
      <ol>
        {visible.map((observation, index) => {
          const value = metricValue(observation, metric) ?? 0;
          const selected = observation.code === selectedCode;
          return (
            <li key={observation.code} className="border-b border-[var(--border)]">
              <button
                type="button"
                onClick={() => onSelect(observation.code)}
                aria-current={selected ? "true" : undefined}
                className={`relative block w-full px-2 py-2.5 text-left transition-colors ${
                  selected ? "bg-[var(--surface-alt)]" : "hover:bg-[var(--surface-alt)]"
                }`}
              >
                <span className="flex items-baseline gap-3">
                  <span className="w-7 shrink-0 text-right text-sm tabular-nums text-[var(--dim)]">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-[var(--text)]">
                      {observation.name}
                    </span>
                    <span className="block truncate text-xs text-[var(--dim)]">
                      {observation.prefecture}
                      {observation.region ? ` ${observation.region}` : ""}・
                      {observation.municipality}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="text-xl font-semibold tabular-nums tracking-tight text-[var(--text)]">
                      {value}
                    </span>
                    <span className="ml-0.5 text-xs text-[var(--dim)]">cm</span>
                  </span>
                </span>
                {/* 値に比例するバー（最大値を100%とする） */}
                <span className="mt-1.5 block h-[3px] overflow-hidden rounded-full bg-[var(--surface-alt)]">
                  <span
                    className="block h-full rounded-full transition-[width] duration-500"
                    style={{
                      width: `${maxValue > 0 ? Math.max((value / maxValue) * 100, value > 0 ? 1.5 : 0) : 0}%`,
                      background: levelFor(metric, value).color,
                    }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {ranked.length > INITIAL_COUNT && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="mt-3 h-10 w-full rounded-full bg-[var(--surface-alt)] text-sm font-medium text-[var(--text)]"
        >
          {expanded
            ? "上位30地点に戻す"
            : `${metricLabel}の全${ranked.length}地点を見る`}
        </button>
      )}
    </div>
  );
}
