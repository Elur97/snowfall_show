import { describe, expect, test } from "bun:test";
import {
  filterObservations,
  levelFor,
  municipalitiesOf,
  prefecturesOf,
  rankObservations,
  summarize,
  type SnowObservation,
} from "./snow";

function observation(partial: Partial<SnowObservation> & { code: string }): SnowObservation {
  return {
    name: partial.code,
    prefecture: "新潟県",
    region: null,
    municipality: "湯沢町",
    lat: 36.9,
    lng: 138.8,
    altitudeM: 350,
    depthCm: 0,
    snowfall3hCm: 0,
    snowfall6hCm: 0,
    snowfall24hCm: 0,
    tempC: -2,
    ...partial,
  };
}

describe("levelFor", () => {
  test("積雪深の段階境界", () => {
    expect(levelFor("depth", 0).index).toBe(0);
    expect(levelFor("depth", 9).index).toBe(1);
    expect(levelFor("depth", 10).index).toBe(2);
    expect(levelFor("depth", 99).index).toBe(4);
    expect(levelFor("depth", 141).index).toBe(5);
    expect(levelFor("depth", 141).label).toBe("100cm以上");
  });

  test("降雪量は積雪深と別のしきい値を使う", () => {
    expect(levelFor("snowfall24h", 9).index).toBe(2);
    expect(levelFor("snowfall24h", 46).index).toBe(5);
    expect(levelFor("snowfall3h", 3).index).toBe(2);
  });
});

describe("rankObservations", () => {
  test("降順で、欠測を除き、同値はコード順", () => {
    const ranked = rankObservations(
      [
        observation({ code: "54836", depthCm: 40 }),
        observation({ code: "54841", depthCm: null }),
        observation({ code: "15041", depthCm: 141 }),
        observation({ code: "31482", depthCm: 40 }),
      ],
      "depth",
    );
    expect(ranked.map((o) => o.code)).toEqual(["15041", "31482", "54836"]);
  });
});

describe("filterObservations / summarize", () => {
  const observations = [
    observation({ code: "54841", municipality: "湯沢町", depthCm: 80 }),
    observation({ code: "54836", municipality: "津南町", depthCm: 0 }),
    observation({ code: "15041", prefecture: "北海道", municipality: "幌加内町", depthCm: 141 }),
  ];

  test("都道府県と市町村で絞り込める", () => {
    expect(filterObservations(observations, { prefecture: "新潟県", municipality: null })).toHaveLength(2);
    expect(
      filterObservations(observations, { prefecture: "新潟県", municipality: "湯沢町" }),
    ).toHaveLength(1);
    expect(filterObservations(observations, { prefecture: null, municipality: null })).toHaveLength(3);
  });

  test("集計は最大地点と雪のある地点数を返す", () => {
    const summary = summarize(observations, "depth");
    expect(summary.stationCount).toBe(3);
    expect(summary.snowyCount).toBe(2);
    expect(summary.max?.code).toBe("15041");
    expect(summary.maxValueCm).toBe(141);
  });

  test("プルダウン候補は重複なく返る", () => {
    expect(prefecturesOf(observations)).toEqual(["新潟県", "北海道"]);
    expect(municipalitiesOf(observations, "新潟県")).toEqual(["湯沢町", "津南町"]);
  });
});
