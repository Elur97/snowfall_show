import { describe, expect, it } from "vitest";
import { nearestPointWithin } from "./mapTap";

describe("nearestPointWithin", () => {
  const candidates = [
    { point: "a", x: 100, y: 100 },
    { point: "b", x: 118, y: 100 },
    { point: "c", x: 180, y: 160 },
  ];

  it("当たり判定が重なっても中心が最も近い地点を選ぶ", () => {
    expect(nearestPointWithin(candidates, { x: 112, y: 100 }, 34)).toBe("b");
    expect(nearestPointWithin(candidates, { x: 106, y: 100 }, 34)).toBe("a");
  });

  it("円の少し外側でも上限距離内なら選べる", () => {
    expect(nearestPointWithin(candidates, { x: 72, y: 100 }, 34)).toBe("a");
  });

  it("上限距離より遠いタップでは何も選ばない", () => {
    expect(nearestPointWithin(candidates, { x: 60, y: 100 }, 34)).toBeNull();
    expect(nearestPointWithin([], { x: 100, y: 100 }, 34)).toBeNull();
  });
});
