import { lazy, Suspense, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchSnowSnapshot } from "./infra/jma";
import { loadCachedSnapshot, saveCachedSnapshot } from "./infra/snapshotStore";
import { PREFECTURES } from "./infra/stationMaster";
import {
  filterObservations,
  municipalitiesOf,
  rankObservations,
  SNOW_METRICS,
  summarize,
  type SnowMetric,
} from "./domain/snow";
import { FilterBar } from "./components/FilterBar";
import { RankingList } from "./components/RankingList";
import { StationDetail } from "./components/StationDetail";
import { StationSearch } from "./components/StationSearch";

// Leaflet は大きいので地図パネルだけ遅延読み込みする
const MapPanel = lazy(() =>
  import("./components/MapPanel").then((module) => ({ default: module.MapPanel })),
);

function formatObservedAt(iso: string): string {
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("month")}月${get("day")}日 ${get("hour")}:${get("minute")}時点`;
}

export function App() {
  // 気象庁の公開JSONは CORS 許可済み（Access-Control-Allow-Origin: *）のため
  // ブラウザから直接取得する。取得に失敗したら前回保存分を表示し続ける。
  const cachedSnapshot = useMemo(() => loadCachedSnapshot(), []);
  const snow = useQuery({
    queryKey: ["snow"],
    queryFn: async ({ signal }) => {
      const snapshot = await fetchSnowSnapshot(signal);
      saveCachedSnapshot(snapshot);
      return snapshot;
    },
    // 前回保存分を即表示し、裏で最新を取得する
    placeholderData: cachedSnapshot ?? undefined,
  });
  const refresh = {
    isPending: snow.isFetching,
    mutate: () => void snow.refetch(),
  };

  const [metric, setMetric] = useState<SnowMetric>("depth");
  const [prefecture, setPrefecture] = useState<string | null>(null);
  const [municipality, setMunicipality] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const observations = useMemo(() => snow.data?.observations ?? [], [snow.data]);
  const filtered = useMemo(
    () => filterObservations(observations, { prefecture, municipality }),
    [observations, prefecture, municipality],
  );
  const ranked = useMemo(() => rankObservations(filtered, metric), [filtered, metric]);
  const summary = useMemo(() => summarize(filtered, metric), [filtered, metric]);
  const municipalities = useMemo(
    () => (prefecture ? municipalitiesOf(observations, prefecture) : []),
    [observations, prefecture],
  );
  const selected =
    filtered.find((observation) => observation.code === selectedCode) ?? ranked[0] ?? null;
  const metricLabel = SNOW_METRICS.find((item) => item.id === metric)?.label ?? "";
  const scopeLabel = municipality ?? prefecture ?? "全国";

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <main className="mx-auto max-w-6xl px-4 pb-10 pt-4 sm:px-6" aria-busy={snow.isFetching}>
        {/* ヘッダー行: 観測時刻・見出し・更新 */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-[var(--dim)]">
              {snow.data?.observedAt
                ? `気象庁アメダス ${formatObservedAt(snow.data.observedAt)}`
                : "気象庁アメダス"}
            </p>
            <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-tight sm:text-[28px]">
              {scopeLabel}の{metricLabel}
            </h1>
            {summary.max && summary.maxValueCm !== null && (
              <p className="mt-1 text-sm text-[var(--dim)]">
                最大{" "}
                <span className="font-medium text-[var(--text)]">{summary.max.name}</span>{" "}
                <span className="font-semibold tabular-nums text-[var(--text)]">
                  {summary.maxValueCm}cm
                </span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => refresh.mutate()}
            disabled={refresh.isPending}
            className="mt-5 h-10 shrink-0 rounded-full border border-[var(--text)] px-4 text-sm font-medium text-[var(--text)] transition-opacity disabled:opacity-40"
          >
            {refresh.isPending ? "取得中…" : "最新に更新"}
          </button>
        </div>
        {(snow.isFetching || snow.isError) && (
          <p className="mt-2 text-xs text-[var(--dim)]" role="status">
            {snow.isFetching
              ? "気象庁から取得しています…"
              : "最新の取得に失敗しました。前回のデータを表示しています。"}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-4 border-t border-[var(--border)] pt-5">
          <FilterBar
            metric={metric}
            onMetricChange={setMetric}
            prefectures={PREFECTURES.filter((prefecture) => observations.some((o) => o.prefecture === prefecture))}
            prefecture={prefecture}
            onPrefectureChange={(next) => {
              setPrefecture(next);
              setMunicipality(null);
            }}
            municipalities={municipalities}
            municipality={municipality}
            onMunicipalityChange={setMunicipality}
          />
          <StationSearch
            observations={observations}
            onPick={(observation) => {
              setPrefecture(observation.prefecture);
              setMunicipality(null);
              setSelectedCode(observation.code);
            }}
          />
        </div>

        {/* 集計ストリップ */}
        <div className="mt-6 grid grid-cols-3 divide-x divide-[var(--border)] border-y border-[var(--border)] py-3">
          <div className="pr-3">
            <p className="text-[11px] text-[var(--dim)]">対象地点</p>
            <p className="text-xl font-semibold tabular-nums tracking-tight">
              {summary.stationCount}
              <span className="ml-0.5 text-xs font-medium text-[var(--dim)]">地点</span>
            </p>
          </div>
          <div className="px-3">
            <p className="text-[11px] text-[var(--dim)]">1cm以上の地点</p>
            <p className="text-xl font-semibold tabular-nums tracking-tight">
              {summary.snowyCount}
              <span className="ml-0.5 text-xs font-medium text-[var(--dim)]">地点</span>
            </p>
          </div>
          <div className="pl-3">
            <p className="text-[11px] text-[var(--dim)]">最大</p>
            <p className="text-xl font-semibold tabular-nums tracking-tight">
              {summary.maxValueCm ?? "—"}
              <span className="ml-0.5 text-xs font-medium text-[var(--dim)]">cm</span>
              {summary.max && (
                <span className="ml-2 truncate text-sm font-medium text-[var(--dim)]">
                  {summary.max.name}
                </span>
              )}
            </p>
          </div>
        </div>

        {snow.isPending ? (
          <p className="py-16 text-center text-sm text-[var(--dim)]">
            気象庁から積雪データを取得しています…
          </p>
        ) : snow.isError ? (
          <div className="py-16 text-center">
            <p className="text-sm text-[var(--dim)]">データを読み込めませんでした。</p>
            <button
              type="button"
              onClick={() => snow.refetch()}
              className="mt-4 h-10 rounded-full bg-[var(--text)] px-5 text-sm font-medium text-[var(--bg)]"
            >
              もう一度試す
            </button>
          </div>
        ) : observations.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm text-[var(--dim)]">
              まだ積雪データが取得できていません。気象庁への接続を確認して更新してください。
            </p>
            <button
              type="button"
              onClick={() => refresh.mutate()}
              disabled={refresh.isPending}
              className="mt-4 h-10 rounded-full bg-[var(--text)] px-5 text-sm font-medium text-[var(--bg)] disabled:opacity-40"
            >
              {refresh.isPending ? "取得中…" : "取得する"}
            </button>
          </div>
        ) : (
          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <div>
              <Suspense
                fallback={
                  <div className="flex h-[420px] items-center justify-center rounded-lg border border-[var(--border)] bg-[#eef3f8] text-sm text-[var(--dim)] sm:h-[620px]">
                    地図を読み込んでいます…
                  </div>
                }
              >
                <MapPanel
                observations={filtered}
                metric={metric}
                selectedCode={selected?.code ?? null}
                onSelect={setSelectedCode}
                onSelectPrefecture={(next) => {
                  setPrefecture(next);
                  setMunicipality(null);
                }}
                  focus={municipality ? "municipality" : prefecture ? "prefecture" : "japan"}
                />
              </Suspense>
              <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">
                出典:{" "}
                <a
                  href="https://www.jma.go.jp/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-[var(--border)] underline-offset-2"
                >
                  気象庁
                </a>
                「今後の雪」アメダス観測値（積雪深・降雪量は1時間ごと更新）。
                地点は積雪を観測する{observations.length}地点。欠測地点は表示していません。
              </p>
            </div>

            <div className="flex flex-col gap-6">
              {selected && <StationDetail observation={selected} metric={metric} />}
              <section aria-label={`${scopeLabel}の${metricLabel}ランキング`}>
                <h2 className="text-base font-semibold tracking-tight">
                  {scopeLabel}の{metricLabel}ランキング
                </h2>
                <div className="mt-2">
                  <RankingList
                    ranked={ranked}
                    metric={metric}
                    metricLabel={metricLabel}
                    selectedCode={selected?.code ?? null}
                    onSelect={setSelectedCode}
                  />
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
