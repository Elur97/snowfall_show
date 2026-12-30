/**
 * ベースマップ画像の取得。
 *
 * 端末から直接地図タイルを読むと環境によって真っ白・真っ暗になるため、
 * サーバー側で静的地図画像を取得して blob にキャッシュし、
 * アプリ自身のオリジンから配る。クライアントはその画像の上に
 * Web Mercator 投影で観測地点の円を重ねる。
 *
 * URL のパラメータは地図ヘルパーの static 形式に合わせる
 * （show_attribution=1 でクレジットを画像に焼き込む）。
 */

export interface BasemapRequest {
  centerLat: number;
  centerLng: number;
  zoom: number;
  width: number;
  height: number;
}

export function basemapCacheKey(request: BasemapRequest): string {
  const round = (value: number) => value.toFixed(3);
  return [
    "basemap-ja",
    round(request.centerLat),
    round(request.centerLng),
    request.zoom,
    `${request.width}x${request.height}`,
  ].join("/");
}

export function basemapUrl(request: BasemapRequest): string {
  const params = new URLSearchParams({
    v: "2067",
    ccb: "4-4",
    center: `${request.centerLat},${request.centerLng}`,
    zoom: String(request.zoom),
    size: `${request.width}x${request.height}`,
    scale: "2",
    language: "ja",
    show_attribution: "1",
    _nc_client_caller: "Muse_Artifact",
    _nc_client_id: "artifact_static",
  });
  return `https://external.xx.fbcdn.net/static_map.php?${params.toString()}`;
}

export async function fetchBasemapImage(request: BasemapRequest): Promise<ArrayBuffer> {
  const response = await fetch(basemapUrl(request), {
    headers: { accept: "image/png" },
  });
  if (!response.ok) {
    throw new Error(`地図画像の取得に失敗しました (HTTP ${response.status})`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/")) {
    throw new Error("地図画像の形式が想定と違います");
  }
  return response.arrayBuffer();
}
