import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/icon";
import { getBankPage } from "@/lib/academic/practice-bank/page-data";
import { bankHref, type SearchParams } from "@/lib/academic/practice-bank/urls";
import { smartCategories } from "@/lib/academic/practice-bank/categories.mjs";
import { insightsHref, questionHref } from "./destinations";
import { BankFilters } from "./bank-filters";
import styles from "./question-bank.module.css";

const paperIcons: IconName[] = ["layers", "book", "notes", "chart", "checklist", "target"];
const answerLabel: Record<string,string> = {
  verified: "Verified answer", partial: "Partial answer", reference: "Official reference", missing: "Answer pending",
};
const monthLabel = (month: string) =>
  new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(month + "-01T00:00:00Z"));
const orderLabel: Record<string,string> = {
  newest: "Newest", repeated: "Most repeated", priority: "Highest priority", difficulty: "Hardest first", random: "Random",
};

function retainedParams(params: SearchParams, target: string, paper: string) {
  return { ...params, target: params.target ?? target, paper: params.paper ?? paper, subject: undefined, page: undefined, session: undefined, error: undefined };
}

export async function QuestionBank({ params }: { params: SearchParams }) {
  const { canSave, facets, filters, results, session, latestSession, sessionMissing } = await getBankPage(params);
  const selection = retainedParams(params, filters.target, filters.paper);
  const currentHref = bankHref(selection);
  const requestKey = crypto.randomUUID();
  const papersByGroup = new Map<string, typeof facets.nodes>();
  const seen = new Set<string>();
  for (const paper of facets.nodes.filter(item => item.kind === "paper")) {
    if (seen.has(paper.id) || ![filters.course, filters.scheme, filters.group].every(id => !id || paper.path.includes(id))) continue;
    seen.add(paper.id);
    const group = paper.groupLabel || "Subjects";
    papersByGroup.set(group, [...(papersByGroup.get(group) ?? []),paper]);
  }
  const label = (id: string) => facets.nodes.find(node => node.id === id)?.label;
  const focused = label(filters.topic || filters.unit || filters.chapter || filters.paper);
  const sourceSummary = filters.source.length ? filters.source.join(" · ") : "All sources";
  const target = facets.attempts.find(item => item.id === filters.target);
  const isFiltered = Boolean(focused || filters.q);
  const category=smartCategories.find(item=>item.id===filters.category);
  return <div className={styles.bank}>
    <header className={styles.heading}><div><h1>Question Bank</h1><p>Explore questions across subjects and examination attempts.</p></div>
      <Icon name="layers" size={24}/></header>
    <BankFilters key={currentHref} filters={filters} facets={facets} signedIn={canSave}/>
    {category && <div className={styles.notice}><Link href={`/practice/smart?${new URLSearchParams({target:filters.target})}`}>Smart Practice</Link>
      <p><strong>{category.label}</strong> · {category.detail}</p></div>}
    {sessionMissing && <p role="status" className={styles.notice}>This saved selection is unavailable.</p>}
    {session && <section className={styles.panel} aria-labelledby="practice-saved"><h2 id="practice-saved">Practice selection saved</h2>
      <Link className={styles.apply} href={`/practice/session/${session.id}`}>Open Practice Session</Link>
      <p>{session.questions.length} {session.questions.length === 1 ? "question" : "questions"} saved in order.</p>
      <ol>{session.questions.map(question => <li key={question.ordinal}><Link href={questionHref(question.id, question.revision)}>{question.title}</Link></li>)}</ol>
    </section>}
    {!isFiltered && !category && [...papersByGroup].map(([group,papers]) => <section key={group} className={styles.group}>
      <h2>{group}</h2><div className={styles.papers}>{papers.map((paper,index) => <Link className={styles.paper} key={paper.id}
        href={bankHref(selection,{ paper: paper.id, module: null, chapter: null, unit: null, topic: null, concept: null })}>
        <Icon name={paperIcons[(index + (group === "Group II" ? 3 : 0)) % paperIcons.length]} size={20}/>
        <strong>{paper.label}</strong><small>{results.paperCounts[paper.id] ?? 0} questions</small><span>Explore chapters <Icon name="arrow" size={14}/></span>
      </Link>)}</div>
    </section>)}
    <div className={styles.resultsLayout}>
      <section aria-labelledby="question-results" className={styles.results}>
        <header className={styles.heading}><div><h2 id="question-results">{focused ?? "Question results"}</h2>
          <p>{results.count} {results.count === 1 ? "matching question" : "matching questions"}</p></div></header>
        {!results.count && <div className={styles.notice}><p>{category?.personal&&!canSave ? "Sign in to see this category." :
          category ? "There are no verified matches for this category and filter combination." : "No questions match these filters."}</p>
          <Link href={category?bankHref({category:category.id,target:filters.target}):"/practice/question-bank"}>Clear filters</Link></div>}
        {results.questions.map(question => <article key={question.id} className={styles.result}>
          <div className={styles.resultMeta}><span>{[question.sourceMonth ? monthLabel(question.sourceMonth) : null, question.sourceType, question.seriesLabel ??
            (question.seriesNumber ? `Series ${question.seriesNumber}` : null)].filter(Boolean).join(" · ") || question.subject}</span>
            {Boolean(question.bookmarked) && <span title="Bookmarked"><Icon name="book" size={16}/></span>}</div>
          <h3>{question.originalNumber ? `Question ${question.originalNumber}` : question.title}</h3>
          <p>{question.preview ?? question.title}</p>
          <div className={styles.resultMeta}><span>{[question.marksHalf == null ? null : `${question.marksHalf / 2} marks`,
            question.difficulty, question.priority, question.repeatCount > 0 ? `${question.repeatCount} verified ${question.repeatCount === 1 ? "appearance" : "appearances"}` : null]
            .filter(Boolean).join(" · ")}</span><span data-verified={question.answer === "verified"}>{answerLabel[question.answer]}</span></div>
          <Link href={questionHref(question.id,question.revision)} className={styles.resultLink}>Preview question <Icon name="chevron" size={15}/></Link>
          <Link href={insightsHref(question.id,question.revision,filters.target)} className={styles.resultLink}>Question Insights <Icon name="chart" size={15}/></Link>
        </article>)}
        {results.pageCount > 1 && <nav aria-label="Question results pages" className={styles.pagination}>
          {results.page > 1 && <Link href={bankHref(selection,{page:String(results.page-1)})}>Previous</Link>}
          <span>Page {results.page} of {results.pageCount}</span>
          {results.page < results.pageCount && <Link href={bankHref(selection,{page:String(results.page+1)})}>Next</Link>}
        </nav>}
      </section>
      <section className={styles.panel} aria-labelledby="custom-practice">
        <h2 id="custom-practice"><Icon name="settings" size={19}/> Custom Practice</h2>
        {params.error && <div role="alert" className={styles.notice}>
          {params.error === "empty" ? <>
            <p>No eligible questions match this selection.</p>
            {filters.target && !category && <Link href={bankHref(selection, { target: "" }) + "#custom-practice"}>Switch to independent practice</Link>}
          </> : <p>Your selection could not be saved. Try again.</p>}
        </div>}
        <form method="post" action={currentHref.replace("/practice/question-bank", "/api/academic/practice-session")} className={styles.builder}>
          <input type="hidden" name="requestKey" value={requestKey}/>
          <label>Number of questions<select name="count" defaultValue="20">{[1,10,20,30,50].map(count => <option key={count}>{count}</option>)}</select></label>
          <label className={styles.check}><input type="checkbox" name="verified" value="1" defaultChecked={filters.answer === "verified"}/> Only questions with verified answers</label>
          <div className={styles.selection}><h3>Your practice selection</h3><strong>{focused ?? "All subjects"}</strong>
            <small>{sourceSummary} · {orderLabel[filters.order]}</small>
            <small>{target ? `Target ${monthLabel(target.month)}` : "Independent practice"}{filters.difficulty ? ` · ${filters.difficulty}` : ""}</small>
            <small>{results.eligibleCount} eligible {results.eligibleCount === 1 ? "question" : "questions"} of {results.count} matching</small>
          </div>
          {canSave ? <button type="submit" className={styles.apply} disabled={!results.eligibleCount}>Start practice session</button> :
            <Link className={styles.apply} href={`/login?next=${encodeURIComponent(currentHref)}`}>Sign in to save a session</Link>}
          {canSave && !category && filters.target && results.count > 0 && results.eligibleCount === 0 &&
            <><p role="status">No matching questions are eligible for this target attempt.</p>
              <button type="submit" className={styles.apply} name="mode" value="independent">Start independent practice</button></>}
        </form>
        {latestSession && <p><Link href={`/practice/session/${latestSession.id}`}>{latestSession.ordinal ? "Resume practice session" : "Open saved practice session"}</Link></p>}
      </section>
    </div>
  </div>;
}
