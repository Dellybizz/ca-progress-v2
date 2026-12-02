"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { filterOptions, scopes } from "@/lib/academic/practice-bank/filters.mjs";
import type { Facets, Filters } from "@/lib/academic/practice-bank/service.mjs";
import styles from "./question-bank.module.css";

const labels: Record<string,string> = {
  paper: "Paper / subject", series: "MTP series", attempt: "Source attempt", target: "Target attempt",
  revisionStatus: "Revision status",
  minMarks: "Minimum marks", maxMarks: "Maximum marks", repeats: "Minimum appearances", q: "Search questions",
  "case-mcq": "Case MCQ", mcq: "MCQ", "true-false": "True / false", "multi-part": "Multi-part",
  verified: "Verified answer", missing: "Answer pending", reference: "Official reference", partial: "Partial answer",
  newest: "Newest", repeated: "Most repeated", random: "Random",
};
const title = (key: string) => labels[key] ?? key.replaceAll("_"," ").replaceAll("-"," ").replace(/^./, char => char.toUpperCase());

export function BankFilters({ filters, facets, signedIn }: { filters: Filters; facets: Facets; signedIn: boolean }) {
  const [scope, setScope] = useState(() => Object.fromEntries(scopes.map(key => [key,filters[key]])));
  const [attempt, setAttempt] = useState(filters.attempt);
  const [sources, setSources] = useState(filters.source);
  const advanced = scopes.some(key => filters[key]) || Boolean(filters.attempt || filters.series || filters.activity || filters.answer ||
    filters.difficulty || filters.priority || filters.applicability || filters.revisionStatus || filters.format.length ||
    filters.bookmarked || filters.due || filters.repeats || filters.minMarks !== null || filters.maxMarks !== null);
  const option = (key: string, empty = "Any") => <label>{title(key)}<select name={key} defaultValue={filters[key as keyof Filters] as string}>
    <option value="">{empty}</option>{filterOptions[key].map(item => <option value={item} key={item}>{title(item)}</option>)}
  </select></label>;
  const attempts = facets.attempts.filter(row => !scope.scheme || row.schemeId === scope.scheme);
  const series = [...new Set(facets.series.filter(item => (!scope.paper || item.paperId === scope.paper) &&
    (!attempt || item.attemptId === attempt)).map(item => item.number))];
  return <form action="/practice/question-bank" className={styles.filters}>
    {filters.category && <input type="hidden" name="category" value={filters.category}/>}
    <div className={styles.search}><Icon name="search" size={18}/><input name="q" aria-label="Search questions" defaultValue={filters.q}
      maxLength={120} placeholder="Search topics, questions, provisions…"/><button type="submit">Search</button></div>
    <fieldset className={styles.chips}><legend className={styles.srOnly}>Question sources</legend>
      <button type="button" className={styles.chip} aria-pressed={!sources.length} onClick={() => setSources([])}>All questions</button>
      {filterOptions.source.map(item => <label key={item} className={styles.chip} data-selected={sources.includes(item)}>
        <input type="checkbox" name="source" value={item} checked={sources.includes(item)}
          onChange={event => setSources(current => event.target.checked ? [...current,item] : current.filter(value => value !== item))}/>{item}</label>)}
    </fieldset>
    <div className={styles.toolbar}>
      <label>Sort by <select name="order" defaultValue={filters.order}>{filterOptions.order.map(item => <option key={item} value={item}>{item === "difficulty" ? "Hardest first" : item === "priority" ? "Highest priority" : title(item)}</option>)}</select></label>
      <Link href="/practice/question-bank">Reset filters</Link>
    </div>
    <details className={styles.advanced}>
      <summary><Icon name="settings" size={16}/> Advanced filters{advanced && <small>Active</small>}<Icon name="chevron" size={14}/></summary>
      <div className={styles.filterGrid}>
        {scopes.map((key,index) => {
          const parents = scopes.slice(0,index).map(parent => scope[parent]).filter(Boolean);
          const options = facets.nodes.filter(item => item.kind === key && parents.every(parent => item.path.includes(parent)));
          const distinct = [...new Map(options.map(item => [item.id,item])).values()];
          return <label key={key}>{title(key)}<select name={key} value={scope[key] ?? ""}
            onChange={event => {
              setScope({ ...scope, [key]: event.target.value, ...Object.fromEntries(scopes.slice(index+1).map(child => [child,""])) });
              if (index < 4) setAttempt("");
            }}>
            <option value="">Any</option>{distinct.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select></label>;
        })}
        <label>Source attempt<select name="attempt" value={attempt} onChange={event => setAttempt(event.target.value)}><option value="">Any</option>
          {attempts.map(item => <option key={item.id} value={item.id}>{item.month}{attempts.filter(row => row.month === item.month).length > 1 ? " · " + item.schemeId : ""}</option>)}</select></label>
        <label>MTP series<select key={`${attempt}:${scope.paper}`} name="series" defaultValue={filters.series ?? ""}><option value="">Any</option>
          {series.map(number => <option key={number} value={number}>Series {number}</option>)}</select></label>
        <label>Target attempt<select name="target" defaultValue={filters.target}><option value="">Independent practice</option>
          {facets.attempts.map(item => <option key={item.id} value={item.id}>{item.month} · {item.schemeId}</option>)}</select></label>
        {option("difficulty")}{option("priority")}{option("applicability")}{option("answer")}
        <label>Minimum marks<input name="minMarks" type="number" min="0" max="999" step=".5" defaultValue={filters.minMarks === null ? "" : filters.minMarks / 2}/></label>
        <label>Maximum marks<input name="maxMarks" type="number" min="0" max="999" step=".5" defaultValue={filters.maxMarks === null ? "" : filters.maxMarks / 2}/></label>
        <label>Minimum verified appearances<input name="repeats" type="number" min="0" max="999" defaultValue={filters.repeats ?? ""}/></label>
        {signedIn && option("activity")}{signedIn && option("revisionStatus")}
      </div>
      <fieldset className={styles.chips}><legend>Question formats</legend>{filterOptions.format.map(item => <label key={item} className={styles.chip}>
        <input type="checkbox" name="format" value={item} defaultChecked={filters.format.includes(item)}/>{title(item)}</label>)}</fieldset>
      {signedIn && <fieldset className={styles.chips}><legend>My practice</legend>
        <label className={styles.chip}><input type="checkbox" name="bookmarked" value="1" defaultChecked={filters.bookmarked}/> Bookmarked</label>
        <label className={styles.chip}><input type="checkbox" name="due" value="1" defaultChecked={filters.due}/> Due for revision</label>
      </fieldset>}
    </details>
    <input type="hidden" name="seed" value={filters.seed}/><button type="submit" className={styles.apply}>Apply filters</button>
  </form>;
}
