/**
 * 絞り込みバー。指標は「積雪深」と「24時間降雪量」の2つだけに絞り、
 * 意味を一言添えた等幅の切り替えにする。場所は都道府県→市町村の連動プルダウン。
 */

import { SNOW_METRICS, type SnowMetric } from "../domain/snow";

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
  "h-11 w-full min-w-0 appearance-none rounded-lg border border-[var(--border)] bg-[var(--surface)] py-0 pl-3.5 pr-9 text-sm font-medium text-[var(--text)] bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%236b7280%22 stroke-width=%222.5%22%3E%3Cpath d=%22m6 9 6 6 6-6%22/%3E%3C/svg%3E')] bg-[position:right_0.85rem_center] bg-no-repeat";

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
    <div className="flex flex-col gap-4">
      {/* 指標の切り替え（2つだけ） */}
      <div>
        <p className="mb-1.5 text-xs font-medium text-[var(--dim)]">見る雪</p>
        <div
          className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-alt)] p-1"
          role="group"
          aria-label="指標の切り替え"
        >
          {SNOW_METRICS.map((item) => {
            const active = item.id === metric;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onMetricChange(item.id)}
                className={`min-w-0 rounded-lg px-3 py-2 text-left transition-colors ${
                  active
                    ? "bg-[var(--text)] text-[var(--bg)]"
                    : "text-[var(--dim)] hover:text-[var(--text)]"
                }`}
              >
                <span className="block truncate text-[15px] font-semibold leading-snug">
                  {item.label}
                </span>
                <span
                  className={`block truncate text-[11px] leading-snug ${
                    active ? "text-white/60" : "text-[var(--dim)]"
                  }`}
                >
                  {item.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 都道府県・市町村プルダウン */}
      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <p className="text-xs font-medium text-[var(--dim)]">場所</p>
          {(prefecture !== null || municipality !== null) && (
            <button
              type="button"
              onClick={() => {
                onPrefectureChange(null);
                onMunicipalityChange(null);
              }}
              className="shrink-0 text-xs font-medium text-[var(--dim)] underline decoration-[var(--border)] underline-offset-4 hover:text-[var(--text)]"
            >
              絞り込みを解除
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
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
            <option value="">{prefecture === null ? "市町村" : "すべての市町村"}</option>
            {municipalities.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
