export type SearchParams = Record<string, string | string[] | undefined>;

export function bankHref(params: SearchParams, updates: Record<string, string | null> = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, session: null, error: null, ...updates })) {
    for (const item of [value].flat()) if (item != null && (item !== "" || key === "target")) query.append(key, item);
  }
  return "/practice/question-bank" + (query.size ? "?" + query : "");
}
