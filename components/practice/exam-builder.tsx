import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { answeringModes, builderKinds } from "@/lib/academic/assessment/paper-builder.mjs";
import { freezeBuilderPaper, freezeOriginalBuilderPaper, frozenBuilderPaper, getExamBuilder, originalBuilderItems, originalBuilderPapers } from "@/lib/academic/assessment/builder-page";
import { StructuredParts } from "@/components/questions/structured-question";
import type { SearchParams } from "@/lib/academic/practice-bank/urls";
import { filterOptions } from "@/lib/academic/practice-bank/filters.mjs";
import { ExamAcknowledgement } from "./exam-instructions";
import s from "./test-centre.module.css";
import form from "./exam-builder.module.css";

const labels:Record<string,string>={quick:"Quick concept test",chapter:"Chapter test","multi-chapter":"Multiple chapter test","half-syllabus":"Partial syllabus test","full-mock":"Full syllabus mock",custom:"Custom examination"};
const value=(x:unknown)=>typeof x==="string"?x:"";

export async function ExamBuilder({params,level,view,owner}: {params:SearchParams;level:string;view:string;owner:string|null}) {
  const back=<Link href="/practice/tests">Tests &amp; Mocks</Link>;
  if(view!=="custom"){
    const papers=owner?await originalBuilderPapers(level,view):[];
    const selected=papers.find(item=>item.id===params.paperId);
    if(selected){
      const items=await originalBuilderItems(selected);
      async function prepare(input:FormData) {
        "use server";
        let id:string;
        try{id=await freezeOriginalBuilderPaper(params,level,view,value(input.get("mode")));}catch{
          redirect(`/practice/tests?view=${view}&level=${level}&error=freeze`);
        }
        redirect(`/practice/tests?view=custom&level=${level}&paperId=${id}`);
      }
      return <section className={s.page}>
        <Link href={`/practice/tests?view=${view}&level=${level}`}>Back to papers</Link>
        <h1>{selected.title}</h1><p>{selected.source} · {selected.marksHalf/2} marks · {selected.duration} min</p>
        <article className={form.paper}><h2>Original instructions</h2><p className={form.instructions}>{selected.instructions}</p></article>
        {!items.length&&<p className={s.empty}>The original question sequence could not be verified for this paper.</p>}
        {items.map(item=>item.question&&<article className={form.paper} key={item.ordinal}>
          <h2>{item.originalNumber} · {item.marksHalf/2} marks</h2><StructuredParts parts={item.question.parts}/>
        </article>)}
        {!!items.length&&new Set(items.map(item=>item.id)).size===items.length&&<form action={prepare} className={form.builder}>
          <label>Answering mode<select name="mode"><option value="handwritten">{answeringModes.handwritten}</option><option value="self-assessment">{answeringModes["self-assessment"]}</option></select></label>
          <button>Prepare original paper and review instructions</button>
        </form>}
      </section>;
    }
    return <section className={s.page}>{back}<h1>{view==="pyq"?"Previous Year Papers":"RTP & MTP Papers"}</h1>
      {params.error==="freeze"&&<p className={s.empty} role="alert">The original paper could not be frozen. Review its published question sequence and marking material.</p>}
      <p className={s.muted}>Browse papers with reviewed original examination instructions.</p>
      {!papers.length&&<p className={s.empty}>{owner?"No approved frozen original papers are available for this level.":"Sign in to browse examination papers."}</p>}
      {papers.map(paper=><article className={form.paper} key={paper.id}>
        <h2><Icon name="tests" size={18}/> {paper.title} · {paper.source}</h2>
        <p>{paper.attempt.split(":").at(-1)} · {paper.marksHalf/2} marks · {paper.duration} min</p>
        <Link href={`/practice/tests?view=${view}&level=${level}&paperId=${encodeURIComponent(paper.id)}`}>View test details</Link>
      </article>)}
      {!owner&&<Link href={`/login?next=${encodeURIComponent(`/practice/tests?view=${view}&level=${level}`)}`}>Sign in</Link>}
      {(view==="pyq"?["pyq"]:["rtp","mtp"]).map(source=><Link key={source} href={`/resources?tab=icai&level=${level}&type=${source}`}>Browse {source.toUpperCase()} reference PDFs</Link>)}
    </section>;
  }
  const model=await getExamBuilder(params,level);
  const saved=owner&&/^[a-f0-9-]{36}$/i.test(value(params.paperId))?await frozenBuilderPaper(owner,value(params.paperId)):null;
  if(saved)return <section className={s.page}>{back}<h1>Examination Instructions</h1><p>{saved.title}</p>
    <div className={s.metrics}><div><strong>{saved.marksHalf/2}</strong><small>Total marks</small></div><div><strong>{saved.duration} min</strong><small>Duration</small></div><div><strong>Strict</strong><small>{answeringModes[saved.mode]}</small></div></div>
    <p>Evaluation: {saved.evaluation.replaceAll("-"," ")}</p>
    <ul className={form.rules}><li>The server timer begins when a supported examination starts.</li><li>Answers and hints stay restricted during the examination.</li><li>An interruption does not pause a running timer.</li><li>Follow the original instructions and choices where supplied.</li></ul>
    {saved.instructions&&<article className={form.paper}><h2>Original instructions</h2><p className={form.instructions}>{saved.instructions}</p></article>}
    <ExamAcknowledgement id={saved.id} mode={saved.mode}/>
  </section>;
  let result;
  let issue=value(params.error)==="freeze"?"The paper could not be saved. Preview the selection again.":"";
  if(params.preview==="1"){
    try{result=await model.plan();}catch(error){issue=error instanceof Error&&/^(Sign in|Choose|Narrow|No exact|The exact)/.test(error.message)?error.message:"The selection could not be checked.";}
  }
  const unique = <T extends {id:string}>(nodes:T[]) => [...new Map(nodes.map(node=>[node.id,node])).values()];
  const papers=unique(model.facets.nodes.filter(node=>node.kind==="paper"&&node.path.some(id=>id.startsWith(level+"."))));
  const chapters=unique(model.facets.nodes.filter(node=>node.kind==="chapter"&&(!model.filters.paper||node.path.includes(model.filters.paper))));
  const topics=unique(model.facets.nodes.filter(node=>node.kind==="topic"&&(!model.filters.paper||node.path.includes(model.filters.paper))));
  const selectedChapters=[params.chapters].flat();
  async function freeze(){
    "use server";
    let id:string;
    try{id=await freezeBuilderPaper(params,level);}catch{redirect(`/practice/tests?view=custom&level=${level}&error=freeze`);}
    redirect(`/practice/tests?view=custom&level=${level}&paperId=${id}`);
  }
  const options=(name:string,values:readonly string[]) => <label>{name[0].toUpperCase()+name.slice(1)}<select name={name} defaultValue={value(params[name])}><option value="">Any</option>{values.map(item=><option key={item}>{item}</option>)}</select></label>;
  return <section className={s.page}>{back}<header className={s.header}><div><h1>Create Your Test</h1><p>Check eligible questions and an exact mark total before freezing a paper.</p></div><Icon name="tests" size={23}/></header>
    {issue&&<p className={s.empty} role="alert">{issue}</p>}
    <form className={form.builder} action="/practice/tests">
      <input type="hidden" name="view" value="custom"/><input type="hidden" name="level" value={level}/><input type="hidden" name="preview" value="1"/>
      <fieldset><legend>Test type</legend>{builderKinds.map(kind=><label key={kind}><input type="radio" name="kind" value={kind} defaultChecked={kind===(params.kind??"custom")}/>{labels[kind]}</label>)}</fieldset>
      <div className={form.grid}>
        <label>Subject<select name="paper" defaultValue={model.filters.paper} required><option value="">Choose a subject</option>{papers.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
        <label>Chapter<select name="chapter" defaultValue={model.filters.chapter}><option value="">Any</option>{chapters.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
        <label>Topic<select name="topic" defaultValue={model.filters.topic}><option value="">Any</option>{topics.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
        <label>Target examination<select name="target" defaultValue={model.filters.target} required><option value="">Choose target</option>{model.facets.attempts.filter(item=>item.schemeId.startsWith(level+".")).map(item=><option key={item.id} value={item.id}>{item.month} · {item.schemeId}</option>)}</select></label>
        <label>Source attempt<select name="attempt" defaultValue={model.filters.attempt}><option value="">Any</option>{model.facets.attempts.filter(item=>item.schemeId.startsWith(level+".")).map(item=><option key={item.id} value={item.id}>{item.month} · {item.schemeId}</option>)}</select></label>
        <label>MTP series<input name="series" type="number" min="1" max="999" defaultValue={value(params.series)}/></label>
        {options("difficulty",filterOptions.difficulty)}{options("priority",filterOptions.priority)}
        {options("format",[...filterOptions.format])}
        <label>Answer availability<select name="answer"><option value="verified">Verified answer and marking material</option></select></label>
      </div>
      <fieldset><legend>Question sources</legend>{filterOptions.source.map(source=><label key={source}><input type="checkbox" name="source" value={source} defaultChecked={model.filters.source.includes(source)}/>{source}</label>)}</fieldset>
      {model.filters.paper&&<label>Selected chapters for multiple-chapter or partial syllabus tests<select name="chapters" multiple size={4} defaultValue={selectedChapters.filter((x):x is string=>typeof x==="string")}>
        {chapters.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
      <div className={form.grid}>{[["marks","Total marks",25,"0.5",200],["duration","Duration in minutes",45,1,300],["count","Question count",5,1,40],["minMarks","Minimum marks per question","",0.5,200],["maxMarks","Maximum marks per question","",0.5,200]].map(([name,label,initial,step,max])=><label key={name}>{label}<input name={String(name)} type="number" min={step} max={max} step={step} defaultValue={value(params[String(name)])||initial} required={initial!==""}/></label>)}</div>
      <fieldset><legend>Answering mode</legend>{Object.entries(answeringModes).map(([mode,label])=><label key={mode}><input type="radio" name="mode" value={mode} defaultChecked={mode===(params.mode??"digital")}/>{label}</label>)}</fieldset>
      {owner?<button>Check question availability</button>:<Link href="/login?next=%2Fpractice%2Ftests%3Fview%3Dcustom">Sign in to prepare a paper</Link>}
    </form>
    {result&&<section className={form.paper}><h2>Examination summary</h2><p>{result.config.marksHalf/2} marks · {result.config.durationMinutes} min · {answeringModes[result.config.mode]}</p>
      <ol>{result.items.map(item=><li key={item.id}>{item.title} · {item.marksHalf/2} marks</li>)}</ol>
      <form action={freeze} className={form.builder}><button>Freeze paper and review instructions</button></form>
    </section>}
  </section>;
}
