import { QUESTION_FORMATS } from "../question-bank/content.mjs";
import { smartCategories } from "./categories.mjs";

export const scopes = ["course", "scheme", "group", "paper", "module", "chapter", "unit", "topic", "concept"];
export const filterOptions = {
  source: ["PYQ", "RTP", "MTP"],
  order: ["newest", "repeated", "priority", "difficulty", "random"],
  difficulty: ["easy", "medium", "hard"],
  priority: ["very-high", "hot", "important", "standard"],
  applicability: ["applicable", "pending", "amendment_required", "historical_only", "outside_syllabus"],
  answer: ["verified", "partial", "reference", "missing"],
  activity: ["unattempted", "completed", "incorrect"],
  revisionStatus: ["due", "upcoming", "completed", "unplanned"],
  format: QUESTION_FORMATS,
};

export function parseFilters(query) {
  const value = name => typeof query[name] === "string" ? query[name] : "";
  const range = (name, max, fallback = null) => {
    const raw = value(name);
    return /^\d{1,6}$/.test(raw) && Number(raw) <= max ? Number(raw) : fallback;
  };
  const marks = name => {
    const raw = value(name);
    return /^\d{1,3}(?:\.5)?$/.test(raw) ? Number(raw) * 2 : null;
  };
  const result = Object.fromEntries(scopes.map(name => [name, /^[a-z0-9_.:-]{1,120}$/i.test(value(name)) ? value(name) : ""]));
  for (const name of ["difficulty", "priority", "applicability", "answer", "activity", "revisionStatus"]) {
    result[name] = filterOptions[name].includes(value(name)) ? value(name) : "";
  }
  for (const name of ["source", "format"]) {
    const values = [query[name]].flat();
    result[name] = filterOptions[name].filter(option => values.includes(option));
  }
  const attempt = name => /^[a-z0-9_.:-]{1,110}:\d{4}-(0[1-9]|1[0-2])$/i.test(value(name)) ? value(name) : "";
  const category = smartCategories.find(item=>item.id===value("category"))?.id ?? "";
  return { ...result, category, q: value("q").trim().slice(0, 120), attempt: attempt("attempt"), target: attempt("target"),
    series: range("series", 999), minMarks: marks("minMarks"), maxMarks: marks("maxMarks"),
    repeats: range("repeats", 999), page: Math.max(1, range("page", 10000, 1)),
    order: filterOptions.order.includes(value("order")) ? value("order") : category==="most-repeated"?"repeated":category==="hot"||category==="important-topics"?"priority":"newest",
    seed: range("seed", 999999, 14237), bookmarked: value("bookmarked") === "1", due: value("due") === "1" };
}
