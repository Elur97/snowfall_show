export interface ScreenCandidate<T> {
  point: T;
  x: number;
  y: number;
}

/**
 * タップ位置に最も近い候補を返す。密集地で当たり判定が重なっても、
 * 上に描かれた円ではなく中心が一番近い地点を選ぶための判定。
 */
export function nearestPointWithin<T>(
  candidates: ScreenCandidate<T>[],
  tap: { x: number; y: number },
  maxDistancePx: number,
): T | null {
  let nearest: T | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    const distance = Math.hypot(candidate.x - tap.x, candidate.y - tap.y);
    if (distance < nearestDistance) {
      nearest = candidate.point;
      nearestDistance = distance;
    }
  }
  return nearestDistance <= maxDistancePx ? nearest : null;
}
