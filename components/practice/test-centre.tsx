import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { StartTest } from "@/components/tests/centre-start";
import { resourceLevels } from "@/lib/resources/curated-types";
import { catalogueKinds, type CentreData } from "@/lib/tests/practice-centre.mjs";
import { testCentreHref, testNavigation, testTypes } from "./test-destinations";
import styles from "./test-centre.module.css";

const metrics = [["Tests taken","checklist"],["Average objective score","target"],["Best objective score","chart"]] as const;
const kindLabel: Record<string,string> = {chapter:"Chapter test",subject:"Subject test",mock:"Mock examination"};
const percent = (value: number | null | undefined) => value == null ? "—" : `${Math.round(value)}%`;
const attempt = (id: string) => `/tests/centre?attempt=${encodeURIComponent(id)}`;

export function TestCentre({data,view,level,timezone,demoNavigate}: {data:CentreData;view:string;level:string;timezone:string;demoNavigate?:(view:string,level:string)=>void}) {
  const type = testTypes.find(item => item.id === view);
  const title = type?.label ?? testNavigation.find(([id]) => id === view && id)?.[1] ?? "Tests & Mocks";
  const date = new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:timezone});
  const values = [data.stats?.taken ?? "—",percent(data.stats?.average),percent(data.stats?.best)];
  const oldCentre = `/tests/centre?level=${level}`;
  const paper = (source:string) => `/resources?tab=icai&level=${level}&type=${source}`;
  const modeLinks: Record<string, [string,string][]> = {
    pyq:[[paper("pyq"),"Browse previous year papers"]],
    rtp:[[paper("rtp"),"Browse revision test papers"],[paper("mtp"),"Browse mock test papers"]],
    custom:[[`${oldCentre}&mode=revision`,"Open personalised revision tests"]],
    live:[[`${oldCentre}&mode=live`,"Open scheduled events and registrations"]],
    history:[[`${oldCentre}&mode=performance`,"Open examination performance"],[`${oldCentre}&mode=attempts`,"Open all Test Centre attempts"],["/tests","Open private test archive"]],
  };
  const recent = view === "" || view === "results";
  return <section className={styles.page}>
    <header className={styles.header}><div>{view&&<Link href={testCentreHref()} onClick={demoNavigate?e=>{e.preventDefault();demoNavigate("",level);}:undefined}>Tests & Mocks</Link>}<h1>{title}</h1>
      <p>{type?.detail ?? (view==="results"?"Review submitted examinations and released objective scores.":view==="history"?"Reopen your recorded attempts and test files.":"Prepare under real examination conditions.")}</p></div><Icon name="calendar" size={23}/></header>
    {(view===""||view==="live"||Object.hasOwn(catalogueKinds,view))&&<nav aria-label="Examination level" className={styles.levels}>
      {resourceLevels.map(value => <Link key={value} aria-current={level===value?"page":undefined}
        href={`/practice/tests?${new URLSearchParams({...view&&{view},level:value})}`} onClick={demoNavigate?e=>{e.preventDefault();demoNavigate(view,value);}:undefined}>{value}</Link>)}
    </nav>}
    {view===""&&<>
      <div className={styles.metrics}>{metrics.map(([label,icon],index)=><div key={label}><Icon name={icon} size={17}/><strong>{values[index]}</strong><small>{label}</small></div>)}</div>
      {data.stats&&<p className={styles.muted}>Across your submitted timed examinations.</p>}
      {!data.stats&&<p className={styles.muted}><Link href="/login?next=%2Fpractice%2Ftests">Sign in</Link> to see your examination history and scores.</p>}
      {data.resume&&<article className={styles.resume}><Icon name="timer" size={20}/><div><strong>{data.resume.title}</strong>
        <p>Active attempt · ends {date.format(data.resume.deadline)} ({timezone})</p></div><Link href={attempt(data.resume.id)}>Resume attempt</Link></article>}
    </>}
    {(view===""||view==="live")&&(data.upcoming?<article className={styles.upcoming}>
      <p className={styles.kicker}>Upcoming mock examination</p><h2>{data.upcoming.title}</h2>
      <p>{data.upcoming.marks_half!=null&&`${data.upcoming.marks_half/2} marks · `}{data.upcoming.duration} minutes</p>
      <div className={styles.date}><Icon name="calendar" size={17}/><time dateTime={new Date(data.upcoming.starts_at).toISOString()}>{date.format(data.upcoming.starts_at)} ({timezone})</time></div>
      <Link href={`${oldCentre}&mode=live&event=${encodeURIComponent(data.upcoming.id)}`}>View examination details</Link>
    </article>:<p className={styles.empty}>{data.stats?"No upcoming examinations are scheduled for this level.":"Sign in to see scheduled examinations."}</p>)}
    {view===""&&<section aria-labelledby="test-types"><h2 id="test-types">Choose your test</h2>
      <div className={styles.tiles}>{testTypes.map(item=><Link key={item.id} href={`${testCentreHref(item.id)}&level=${level}`} onClick={demoNavigate?e=>{e.preventDefault();demoNavigate(item.id,level);}:undefined}>
        <Icon name={item.icon} size={21}/><strong>{item.label}</strong><small>{item.detail}</small>
      </Link>)}</div></section>}
    {Object.hasOwn(catalogueKinds,view)&&<section className={styles.list} aria-label="Published examinations">
      <div className={styles.links}><Link href={`/practice/tests?view=custom&level=${level}&kind=${view==="multiple"?"multi-chapter":view==="mock"?"full-mock":view}`}>Configure this test type</Link></div>
      {!data.stats?<p className={styles.empty}><Link href={`/login?next=${encodeURIComponent(`${testCentreHref(view)}&level=${level}`)}`}>Sign in</Link> to browse published tests.</p>:
        !data.catalogue.length&&<p className={styles.empty}>No published tests match this type and level.</p>}
      {data.catalogue.map(test=><article className={styles.row} key={test.id}><Icon name="tests" size={19}/>
        <div><h2>{test.title}</h2><p>{test.duration} minutes</p></div>
        <StartTest id={test.id}/>
      </article>)}</section>}
    {!!modeLinks[view]&&<div className={styles.tiles}>{modeLinks[view].map(([href,label])=><Link key={href} href={href}><Icon name="arrow" size={18}/><strong>{label}</strong></Link>)}</div>}
    {view==="custom"&&<p className={styles.muted}>Personalised revision uses the existing chapter-based generator. A custom examination builder will be available separately.</p>}
    {recent&&<section aria-labelledby="recent-tests"><div className={styles.sectionHead}><h2 id="recent-tests">{view?"Submitted examinations":"Recent examinations"}</h2>
      {!view&&<Link href={testCentreHref("results")}>My results</Link>}</div>
      {!data.recent.length&&<p className={styles.empty}>{data.stats?"Submitted examinations will appear here.":"Sign in to see your recent examinations."}</p>}
      {data.recent.map(row=>{
        const score = row.score!=null&&row.possible!=null&&row.possible>0 ? `${row.score/2}/${row.possible/2}` : row.embargoed?"Awaiting release":"Submitted";
        return <Link className={styles.row} key={row.id} href={attempt(row.id)}>
          <Icon name="tests" size={18}/><div><strong>{row.title}</strong><p>{kindLabel[row.kind] ?? "Examination"} · {date.format(row.submitted_at)}</p></div>
          <span>{score}</span><Icon name="chevron" size={15}/></Link>;
      })}
    </section>}
    {view===""&&<footer className={styles.links}><Link href={testCentreHref("history")}>Test history</Link><Link href="/tests/centre">Existing Test Centre</Link></footer>}
  </section>;
}
