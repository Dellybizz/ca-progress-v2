import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/data-view";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { insightsHref, questionHref } from "./destinations";
import type { Insights } from "@/lib/academic/intelligence/student-insights.mjs";
import styles from "./smart.module.css";

const factorNames:Record<string,string>={
  examFrequency:"Actual exam frequency",recency:"Recency",syllabusImportance:"Syllabus importance",rtpMtpFrequency:"RTP and MTP frequency",
  amendmentRelevance:"Amendment relevance",conceptComplexity:"Concept complexity",reasoning:"Reasoning",solvingSteps:"Solving steps",
  solvingTime:"Solving time",traps:"Common traps",
};
const groups=[
  ["exact_repeat","Exact repeats","Same substantive question","redo"],
  ["numeric_variant","Numerical variants","Different figures","chart"],
  ["reworded_repeat","Reworded questions","Same task in different words","notes"],
  ["structural_variant","Structural variants","Different question structure","layers"],
  ["concept_related","Related concepts","Shared learning objectives","target"],
] as const;
const readable=(value:string)=>value.replaceAll("_"," ").replaceAll("-"," ").replace(/^./,letter=>letter.toUpperCase());
const month=(value:string|null)=> value?new Intl.DateTimeFormat("en-IN",{month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(value+"-01T00:00:00Z")):"—";

export function QuestionInsights({data,id,revision,target}:{data:Insights;id:string;revision:number;target:string}) {
  const {scores,metrics,question,applicability,sources,relations}=data;
  const hot=["hot","very-high"].includes(scores.priority?.category??"");
  const metricsList=[
    ["Priority score",scores.priority?.score!=null?`${scores.priority.score}/100`:"Insufficient data"],
    ["Academic difficulty",scores.difficulty?.category?readable(scores.difficulty.category):"Unclassified"],
    ["Actual exam appearances",metrics.pyqAppearances],
    ["RTP / MTP appearances",metrics.rtpAppearances+metrics.mtpAppearances],
  ];
  return <section className={styles.surface}>
    <header><Link href="/practice/smart">Smart Practice</Link><h1>Question Insights</h1><p>{question.subject} · {question.title}</p></header>
    {hot&&<p className={styles.hot}>Hot question</p>}
    <div className={styles.metrics}>{metricsList.map(([label,value])=><div className={styles.metric} key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    <section><h2>Why these classifications?</h2>
      {([["Priority",scores.priority],["Difficulty",scores.difficulty]] as const).map(([label,score])=><div className={styles.divided} key={label}>
        <h3>{label}{score&&` · Rule version ${score.ruleRevision}`}</h3>
        {score?.contributions.length?<ul className={styles.reasons}>{score.contributions.map(factor=><li key={factor.key}>
          {factorNames[factor.key]} · {factor.points.toFixed(1)} points
        </li>)}</ul>:<p className={styles.hint}>No reviewed factor breakdown is available for this selection.</p>}
      </div>)}
    </section>
    <section className={styles.divided}><h2>Previous appearances</h2>
      {sources.length?<><p className={styles.hint}>RTP {metrics.rtpAppearances} · MTP {metrics.mtpAppearances}{data.target&&` · Through ${month(data.target)}`}</p>
        <Table label="Question source occurrences" layout="scroll" scrollClassName={styles.tableWrap}><TableHeader><TableRow><TableHead scope="col">Attempt</TableHead><TableHead scope="col">Source</TableHead><TableHead scope="col">Question</TableHead></TableRow></TableHeader>
          <TableBody>{sources.map(row=><TableRow key={row.id}><TableCell>{month(row.attempt)}</TableCell><TableCell>{row.sourceType}{row.series!=null&&` · Series ${row.series}`}</TableCell><TableCell>{row.originalNumber}</TableCell></TableRow>)}</TableBody>
        </Table>
        {metrics.totalVerifiedOccurrences>sources.length&&<p className={styles.hint}>Showing the {sources.length} latest verified appearances.</p>}
      </>:<p className={styles.hint}>No verified source appearances are available for this selection.</p>}
      <p className={styles.hint}>{applicability? `Target applicability · ${readable(applicability)}`:"Choose a target attempt in Smart Practice to check applicability."}</p>
    </section>
    <section className={styles.divided}><h2>Related questions and variants</h2>
      <p className={styles.hint}>{question.chapter}</p>
      <div className={styles.metrics}>{groups.map(([kind,label,detail,icon])=>{
        const rows=relations.filter(row=>row.kind===kind);
        return <details className={styles.related} key={kind}><summary><div><Icon name={icon} size={17}/><Icon name="chevron" size={14}/></div>
          <span>{rows[0]?.total??0}</span><strong>{label}</strong><small>{detail}</small></summary>
          {rows.length?<ul>{rows.map(row=><li key={`${row.id}:${row.revision}`}><Link href={insightsHref(row.id,row.revision,target)}>{row.title}</Link></li>)}</ul>:<p className={styles.hint}>No verified matches yet.</p>}
        </details>;
      })}</div>
    </section>
    <p className={styles.hint}>Reviewed classifications support preparation. Exam content can differ.</p>
    <Link href={questionHref(id,revision)}>Preview question</Link>
  </section>;
}

