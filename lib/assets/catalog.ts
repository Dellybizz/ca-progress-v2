import catalog from "../../config/assets/catalog.json";

/** Build-time public catalogue: no HTTP lookup and no user/session data. */
export const publicAssets = catalog.entries;
export type AssetId = keyof typeof publicAssets;
export type AssetTarget = "web" | "native";
export const getAsset = (id: AssetId) => publicAssets[id];
export function assetUrl(id: AssetId, target: AssetTarget = "web"): string {
  const url = getAsset(id).url;
  return target === "native" ? url.slice(1) : url;
}
