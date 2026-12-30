/** Canonical public origin and explicitly indexable public routes. */
export const PUBLIC_SITE_ORIGIN = "https://caprogress.in";
export const PUBLIC_SITE_HOST = new URL(PUBLIC_SITE_ORIGIN).hostname;
export const PUBLIC_RESOURCES_PATH = "/resources";
export const PUBLIC_INDEXABLE_PATHS = ["/", PUBLIC_RESOURCES_PATH] as const;

const campaignKeys = new Set(["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]);

export function isPublicResourcesQuery(keys: Iterable<string>) {
  return Array.from(keys).every(key => campaignKeys.has(key));
}

export function isPublicIndexablePath(pathname: string) {
  return PUBLIC_INDEXABLE_PATHS.some(path => path === pathname);
}
