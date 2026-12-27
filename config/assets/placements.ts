import iconCatalog from "./icon-catalog.json";
/** Approved default logo policy. Placement is semantic, never a one-off asset filename. */
export const brandPlacements = {
  desktopNavigation: {variant:"horizontal",tone:"auto"},
  compactNavigation: {variant:"symbol",tone:"auto"},
  adminNavigation: {variant:"symbol",tone:"auto"},
  publicNavigation: {variant:"symbol",tone:"auto"},
  authentication: {variant:"horizontal",tone:"light"},
  loading: {variant:"symbol",tone:"auto"},
  offline: {variant:"horizontal",tone:"auto"},
  error: {variant:"horizontal",tone:"auto"},
  documentCover: {variant:"horizontal",tone:"auto"},
  documentWatermark: {variant:"symbol",tone:"mono"},
} as const;
export type BrandPlacement = keyof typeof brandPlacements;
export const iconSizes = iconCatalog.metrics.sizes;

/** Shared optical weights; viewer paths retain the PDF-compatible stroke. */
export const iconStroke = iconCatalog.metrics.stroke;
