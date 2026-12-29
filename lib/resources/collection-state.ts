/** Versioned, account/academic-context scoped, session-only collection UI state.
 * This is presentation state, never an authorization source or document cache.
 */
export type ResourceFilters = { level: string; subject: string; category: string; group: string; attempt: string };
export type ResourceParams = Record<string, string | string[] | undefined>;
export type ResourceBrowseState = {
  filters: ResourceFilters; query: string; layout: "cards" | "list"; page: number;
  sidebarDesktop?: boolean; sidebarMobile?: boolean; saved: string[]; tab: "browse" | "study"; scroll: number;
};
const levelCodes = [ "foundation", "intermediate", "final"];
const field = (value: unknown) => typeof value === "string" ? value.slice(0, 160) : "";
const groupCode = (value: string) => /^(group\s*)?(1|i)$/i.test(value.trim()) ? "Group 1" : /^(group\s*)?(2|ii)$/i.test(value.trim()) ? "Group 2" : "";
const pageNumber = (value: unknown) => Math.max(1, Math.min(100000, Math.floor(Number(value)) || 1));
export function defaultResourceFilters(level: string): ResourceFilters {
  return { level: levelCodes.includes(level) ? level : "intermediate", subject: "", category: "", group: "", attempt: "" };
}
export function resourceBrowseDefaults(level: string, params: ResourceParams = {}): ResourceBrowseState {
  const filters = defaultResourceFilters(level);
  const requestedLevel = field(params.level);
  if (requestedLevel && levelCodes.includes(requestedLevel)) filters.level = requestedLevel;
  for (const key of ["subject", "category", "group", "attempt"] as const) filters[key] = field(params[key]);
  filters.category ||= field(params.type);
  filters.group = filters.level === "foundation" ? "" : groupCode(filters.group);
  return { filters, query: field(params.q), layout: "cards", page: pageNumber(params.page), saved: [], tab: "browse", scroll: 0 };
}
export function hasResourceQuery(params: ResourceParams) {
  return ["level", "subject", "category", "type", "group", "attempt", "q", "page"].some(key => typeof params[key] === "string");
}
export function restoreResourceBrowse(raw: unknown, initial: ResourceBrowseState, explicit: boolean): ResourceBrowseState {
  if (!raw || typeof raw !== "object") return initial;
  const value = raw as Partial<ResourceBrowseState>;
  const filters = value.filters && typeof value.filters === "object" ? value.filters : initial.filters;
  const restoredFilters = defaultResourceFilters(levelCodes.includes(field(filters.level)) ? field(filters.level) : initial.filters.level);
  for (const key of ["subject", "category", "group", "attempt"] as const) restoredFilters[key] = field(filters[key]);
  restoredFilters.group = restoredFilters.level === "foundation" ? "" : groupCode(restoredFilters.group);
  return { ...initial, filters: explicit ? initial.filters : restoredFilters,
    query: explicit ? initial.query : field(value.query), page: explicit ? initial.page : pageNumber(value.page),
    layout: value.layout === "list" ? "list" : "cards",
    sidebarDesktop: typeof value.sidebarDesktop === "boolean" ? value.sidebarDesktop : undefined,
    sidebarMobile: typeof value.sidebarMobile === "boolean" ? value.sidebarMobile : undefined,
    saved: Array.isArray(value.saved) ? [...new Set(value.saved.filter((id): id is string => typeof id === "string" && id.length <= 256))].slice(0, 1000) : [],
    tab: !explicit && value.tab === "study" ? "study" : "browse",
    scroll: explicit ? 0 : Math.max(0, Math.min(10000000, Number(value.scroll) || 0)) };
}
export const resourceSessionKey = (scope: string) => "ca:collection:resources:v1:" + scope;
export function swapResourceOrder(ids: string[], source: string, target: string) {
  const from = ids.indexOf(source), to = ids.indexOf(target);
  if (from < 0 || to < 0 || from === to) return ids;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

