/**
 * 絞り込みバー。指標のピル型セグメントと、都道府県→市町村の連動プルダウン。
 * godly.website のチップ列のように、アクティブは黒ピルで示す。
 */

import { SNOW_METRICS, type SnowMetric } from "../../../server/src/domain/snow";

interface FilterBarProps {
  metric: SnowMetric;
  onMetricChange: (metric: SnowMetric) => void;
  prefectures: string[];
  prefecture: string | null;
  onPrefectureChange: (prefecture: string | null) => void;
  municipalities: string[];
  municipality: string | null;
  onMunicipalityChange: (municipality: string | null) => void;
}

const selectClass =
  "h-10 appearance-none rounded-full border border-[var(--border)] bg-[var(--surface)] py-0 pl-4 pr-9 text-sm font-medium text-[var(--text)] bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%236b7280%22 stroke-width=%222.5%22%3E%3Cpath d=%22m6 9 6 6 6-6%22/%3E%3C/svg%3E')] bg-[position:right_0.85rem_center] bg-no-repeat";

export function FilterBar({
  metric,
  onMetricChange,
  prefectures,
  prefecture,
  onPrefectureChange,
  municipalities,
  municipality,
  onMunicipalityChange,
}: FilterBarProps) {
  return (
    <div className="flex flex-col gap-3">
      {/* 指標セグメント */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="指標の切り替え">
        {SNOW_METRICS.map((item) => {
          const active = item.id === metric;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => onMetricChange(item.id)}
              className={`h-10 rounded-full px-4 text-sm font-medium transition-colors ${
                active
                  ? "bg-[var(--text)] text-[var(--bg)]"
                  : "bg-[var(--surface-alt)] text-[var(--dim)] hover:text-[var(--text)]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* 都道府県・市町村プルダウン */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="prefecture-select">
          都道府県で絞り込む
        </label>
        <select
          id="prefecture-select"
          className={selectClass}
          value={prefecture ?? ""}
          onChange={(event) => onPrefectureChange(event.target.value || null)}
        >
          <option value="">全国</option>
          {prefectures.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="municipality-select">
          市町村で絞り込む
        </label>
        <select
          id="municipality-select"
          className={`${selectClass} disabled:opacity-40`}
          value={municipality ?? ""}
          disabled={prefecture === null}
          onChange={(event) => onMunicipalityChange(event.target.value || null)}
        >
          <option value="">{prefecture === null ? "市町村（都道府県を選択）" : "すべての市町村"}</option>
          {municipalities.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>

        {(prefecture !== null || municipality !== null) && (
          <button
            type="button"
            onClick={() => {
              onPrefectureChange(null);
              onMunicipalityChange(null);
            }}
            className="h-10 rounded-full px-3 text-sm font-medium text-[var(--dim)] underline decoration-[var(--border)] underline-offset-4 hover:text-[var(--text)]"
          >
            絞り込みを解除
          </button>
        )}
      </div>
    </div>
  );
}
