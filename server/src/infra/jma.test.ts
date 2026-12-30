import { describe, expect, test } from "bun:test";
import {
  mergeObservations,
  obstimeToIso,
  parseSnowGeoJson,
  parseTempMap,
  pickAnalysisTime,
  type SnowElementValues,
} from "./jma";

describe("pickAnalysisTime", () => {
  test("予報（先頭）ではなく最新の解析時刻を選ぶ", () => {
    const payload = [
      { basetime: "20261230130000", validtime: "20261230190000", elements: ["snowd"] },
      {
        basetime: "20261230130000",
        validtime: "20261230130000",
        elements: ["snowd", "amds_snowd"],
      },
      {
        basetime: "20261230120000",
        validtime: "20261230120000",
        elements: ["snowd", "amds_snowd"],
      },
    ];
    expect(pickAnalysisTime(payload)).toBe("20261230130000");
  });

  test("解析時刻がなければ例外", () => {
    expect(() => pickAnalysisTime([])).toThrow();
  });
});

function feature(code: string, remark: string, value: string, nameJP = "湯沢") {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [138.81, 36.942] },
    properties: {
      code,
      remark,
      nameJP,
      obstimeJST: "2026/12/30 22:00",
      snowd: value,
    },
  };
}

describe("parseSnowGeoJson", () => {
  test("remark が 8 の地点だけを値として取り、非観測を 0 と混同しない", () => {
    const parsed = parseSnowGeoJson(
      {
        type: "FeatureCollection",
        features: [feature("54841", "8", "46"), feature("44132", "32767", "32767", "東京")],
      },
      "amds_snowd",
    );
    expect(parsed.values.get("54841")).toBe(46);
    expect(parsed.values.has("44132")).toBe(false);
    expect(parsed.obstimeJst).toBe("2026/12/30 22:00");
  });

  test("形式が想定と違えば例外", () => {
    expect(() => parseSnowGeoJson({ features: [{ properties: {} }] }, "amds_snowd")).toThrow();
  });
});

describe("parseTempMap", () => {
  test("品質フラグ 0 の気温だけを取る", () => {
    const temps = parseTempMap({
      "54841": { temp: [-1.2, 0] },
      "54836": { temp: [null, 0] },
      "15041": { temp: [-9.0, 1] },
      "44132": {},
    });
    expect(temps.get("54841")).toBe(-1.2);
    expect(temps.size).toBe(1);
  });
});

describe("obstimeToIso", () => {
  test("JST の観測時刻を ISO 8601 にする", () => {
    expect(obstimeToIso("2026/12/30 22:00")).toBe("2026-12-30T22:00:00+09:00");
  });
});

describe("mergeObservations", () => {
  const empty: SnowElementValues = {
    values: new Map(),
    names: new Map(),
    coordinates: new Map(),
    obstimeJst: null,
  };

  test("マスタと join し、欠けた要素は null のまま残す", () => {
    const depth: SnowElementValues = {
      values: new Map([["54841", 80]]),
      names: new Map([["54841", "湯沢"]]),
      coordinates: new Map([["54841", [138.81, 36.942]]]),
      obstimeJst: "2026/12/30 22:00",
    };
    const snowfall24h: SnowElementValues = {
      ...empty,
      values: new Map([["54841", 46]]),
    };
    const merged = mergeObservations(
      { depth, snowfall3h: empty, snowfall6h: empty, snowfall24h },
      new Map([["54841", -1.2]]),
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      code: "54841",
      name: "湯沢",
      prefecture: "新潟県",
      municipality: "湯沢町",
      depthCm: 80,
      snowfall24hCm: 46,
      snowfall3hCm: null,
      tempC: -1.2,
    });
  });
});
