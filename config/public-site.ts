/** Canonical public origin and explicitly indexable public routes. */
export const PUBLIC_SITE_ORIGIN = "https://caprogress.in";
export const PUBLIC_SITE_HOST = new URL(PUBLIC_SITE_ORIGIN).hostname;
export const PUBLIC_INDEXABLE_PATHS = ["/"] as const;
export function isPublicIndexablePath(pathname: string) {
  return PUBLIC_INDEXABLE_PATHS.some(path => path === pathname);
}
