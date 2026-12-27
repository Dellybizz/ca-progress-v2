export function normalizeSearchQuery(query: string) {
  return query.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Match each word across all indexed labels without changing result order. */
export function matchesSearch(query: string, ...fields: string[]) {
  const terms = normalizeSearchQuery(query).split(" ");
  const text = normalizeSearchQuery(fields.join(" "));
  return terms.every(term => text.includes(term));
}
