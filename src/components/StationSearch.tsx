/**
 * 地点検索。地点名・市町村名・都道府県名の部分一致で候補を出し、
 * 選ぶとその都道府県に絞り込んで地点を選択する。
 */

import { useMemo, useState } from "react";
import type { SnowObservation } from "../domain/snow";

interface StationSearchProps {
  observations: SnowObservation[];
  onPick: (observation: SnowObservation) => void;
}

export function StationSearch({ observations, onPick }: StationSearchProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const results = useMemo(() => {
    const needle = query.trim();
    if (needle.length === 0) return [];
    return observations
      .filter(
        (observation) =>
          observation.name.includes(needle) ||
          observation.municipality.includes(needle) ||
          observation.prefecture.includes(needle),
      )
      .slice(0, 8);
  }, [observations, query]);

  return (
    <div className="relative">
      <label className="sr-only" htmlFor="station-search">
        地点を検索
      </label>
      <input
        id="station-search"
        type="search"
        value={query}
        placeholder="地点を検索（例: 湯沢、津南、新潟市）"
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setQuery("");
            setOpen(false);
          }
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--text)]"
      />
      {open && query.trim().length > 0 && (
        <ul className="absolute inset-x-0 top-full z-10 mt-2 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-lg">
          {results.length === 0 ? (
            <li className="px-5 py-3 text-sm text-[var(--dim)]">
              「{query.trim()}」に一致する地点はありません
            </li>
          ) : (
            results.map((observation) => (
              <li key={observation.code}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(observation);
                    setQuery("");
                    setOpen(false);
                  }}
                  className="flex w-full items-baseline justify-between gap-3 px-5 py-2.5 text-left hover:bg-[var(--surface-alt)]"
                >
                  <span className="text-sm font-medium text-[var(--text)]">
                    {observation.name}
                    <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                      {observation.prefecture}・{observation.municipality}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-[var(--dim)]">
                    積雪 {observation.depthCm ?? "—"}cm
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
