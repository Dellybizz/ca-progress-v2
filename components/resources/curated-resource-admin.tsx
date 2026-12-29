'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/data-view";
import { VirtualList } from "@/components/ui/virtual-list";
import {useState, type FormEvent} from 'react';
import manager from "./resource-manager.module.css";
import {ResourcePdfCover} from "./resource-pdf-cover";
import {useRouter} from 'next/navigation';
import {coverageStatuses, resourceCategories, resourceLevels, type ArchiveCoverage, type CuratedResource, type CuratedRevision} from '@/lib/resources/curated-types';
import {readCuratedCsv} from '@/lib/resources/curated-import';
import styles from './curated-library.module.css';

type Entry = CuratedResource & {state: string; updated_at: string; source_url: string | null; correction_id: string | null};
const fields = ['title','subject','group_label','chapter','year','session','scheme','applicability'] as const;
const labels = ['Title','Subject','Group','Chapter','Year','Exam session or series','Syllabus scheme','Applicability / assessment year'];
const revisionKey = (revision: CuratedRevision) => JSON.stringify([revision.resource_id, revision.version]);
const required = new Set(['title','subject','year','session','scheme']);

export function CuratedResourceAdmin({resources,coverage,revisions}: {resources: Entry[];coverage: ArchiveCoverage[];revisions: CuratedRevision[]}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Entry>();
  const [coverEditing, setCoverEditing] = useState<Entry>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [coverageLevel, setCoverageLevel] = useState('intermediate');
  const [coverageYear, setCoverageYear] = useState('');
  const coverageKey = (item: Pick<ArchiveCoverage, 'level'|'subject'|'year'|'session'|'category'|'scheme'>, kind: string) =>
    JSON.stringify([item.level,item.subject,item.year,item.session,item.category,item.scheme,kind]).toLowerCase();
  const inventory = new Map<string, ArchiveCoverage & {displayStatus?: string}>();
  for (const row of coverage) inventory.set(coverageKey(row,row.kind),row);
  const pending = new Set<string>();
  const published = resources.filter(item => item.state === 'published');
  for (const item of resources) {
    if (item.state === 'archived') continue;
    for (const kind of item.has_answer ? ['paper','answer'] as const : ['paper'] as const) {
      const key = coverageKey(item,kind);
      if (item.state === 'published') inventory.set(key,{...item,kind,status:'awaiting_verification',displayStatus:'Available'});
      else {
        pending.add(key);
        if (!inventory.has(key)) inventory.set(key,{...item,kind,status:'awaiting_verification'});
      }
    }
  }
  const coverageRows = [...inventory.entries()]
    .filter(([,row]) => row.level === coverageLevel && (!coverageYear || String(row.year) === coverageYear))
    .sort(([,a],[,b]) => b.year - a.year || a.subject.localeCompare(b.subject) || a.session.localeCompare(b.session));

  async function post(form: FormData) {
    const result = await fetch('/api/admin/curated-resources', {method: 'POST', headers: {'x-ca-curated-editor': '1'}, body: form});
    if (!result.ok) throw new Error((await result.json().catch(() => null))?.error ?? 'The request failed.');
  }

  async function perform(action: () => Promise<string>) {
    setBusy(true);
    setStatus('');
    try { setStatus(await action()); }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Unable to save.'); }
    finally { setBusy(false); router.refresh(); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void perform(async () => {
      await post(form);
      if (editing) setEditing(undefined);
      element.reset();
      return 'Resource saved.';
    });
  }

  function bulk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void perform(async () => {
      const manifest = form.get('manifest');
      if (!(manifest instanceof File) || !manifest.size || manifest.size > 256 * 1024) throw new Error('Choose a CSV or JSON manifest under 256 KiB.');
      const text = await manifest.text();
      const rows: unknown = manifest.name.toLowerCase().endsWith('.csv') ? readCuratedCsv(text) : JSON.parse(text);
      if (!Array.isArray(rows) || !rows.length || rows.length > 100) throw new Error('Use a manifest array with 1 to 100 entries.');
      const files = new Map<string, File>();
      for (const file of form.getAll('pdfs')) {
        if (!(file instanceof File) || !file.size) continue;
        if (files.has(file.name)) throw new Error(`Duplicate filename: ${file.name}`);
        files.set(file.name, file);
      }
      let imported = 0;
      const failures: string[] = [];
      for (const [index, row] of rows.entries()) {
        try {
          if (!row || typeof row !== 'object' || !files.has(row.paper) || (row.answer && !files.has(row.answer))) {
            throw new Error('The manifest refers to a missing PDF.');
          }
          const payload = new FormData();
          for (const key of [...fields, 'level', 'category', 'source_url']) payload.set(key, String(row[key] ?? ''));
          payload.set('paper', files.get(row.paper)!);
          if (row.answer) payload.set('answer', files.get(row.answer)!);
          await post(payload);
          imported++;
        } catch (error) {
          failures.push(`Row ${index + 1}: ${error instanceof Error ? error.message : 'Import failed.'}`);
        }
      }
      return [`${imported} of ${rows.length} drafts imported.`, ...failures].join('\n');
    });
  }

  const [search,setSearch]=useState("");
  const [level,setLevel]=useState("");
  const [subject,setSubject]=useState("");
  const [category,setCategory]=useState("");
  const [attempt,setAttempt]=useState("");
  const [state,setState]=useState("");
  const subjects=[...new Set(resources.map(item=>item.subject))].sort();
  const attempts=[...new Set(resources.map(item=>item.session+" "+item.year))];
  const visible=resources.filter(item=>(!level||item.level===level)&&(!subject||item.subject===subject)&&
    (!category||item.category===category)&&(!attempt||item.session+" "+item.year===attempt)&&(!state||item.state===state)&&
    [item.title,item.subject,item.category,item.session,item.year].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return <div className={styles.library}>
    <p>{published.length} published � {resources.filter(item => item.state === 'draft').length} awaiting review</p>
    <p role="status" className={styles.status}>{status}</p>
    <section className={manager.card} aria-label="Resource catalogue">
      <div className={manager.toolbar}>
        <label>Search materials<input type="search" placeholder="Subject, type or attempt" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <label>Course<select value={level} onChange={e=>setLevel(e.target.value)}><option value="">All courses</option>{resourceLevels.map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Subject<select value={subject} onChange={e=>setSubject(e.target.value)}><option value="">All subjects</option>{subjects.map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Type<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All types</option>{Object.entries(resourceCategories).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <label>Attempt<select value={attempt} onChange={e=>setAttempt(e.target.value)}><option value="">All attempts</option>{attempts.map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Status<select value={state} onChange={e=>setState(e.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
      </div>
      {visible.length===0?<p className={manager.empty}>No materials match these filters.</p>:<Table label="Manage materials" layout="scroll" scrollClassName={manager.scroll} className={manager.table}>
       <TableHeader><TableRow><TableHead scope="col">Material</TableHead><TableHead scope="col">Details</TableHead><TableHead scope="col">Status</TableHead><TableHead scope="col">Last updated</TableHead><TableHead scope="col">Actions</TableHead></TableRow></TableHeader>
       <TableBody>{visible.map(item => <TableRow key={item.id}>
        <TableHead scope="row"><div className={manager.material}><ResourcePdfCover key={item.updated_at} className={manager.cover} source={'/api/curated-resources/'+encodeURIComponent(item.id)+'/paper?draft=1&v='+encodeURIComponent(item.updated_at)}/><span>{item.title}</span></div></TableHead>
        <TableCell><span className={manager.tag}>{item.session} {item.year}</span> <span className={manager.tag}>{resourceCategories[item.category]}</span><small>{item.subject} · {item.scheme}</small></TableCell>
        <TableCell><span className={manager.badge} data-state={item.state}>{item.state}</span></TableCell>
        <TableCell><time dateTime={item.updated_at}>{item.updated_at.slice(0,10)}</time></TableCell>
        <TableCell><div className={styles.links}>
          {item.source_url && <a href={item.source_url} rel="noreferrer">Official source</a>}
          {item.correction_id && <a href={`/resources/library/${item.correction_id}?draft=1`}>Preview correction</a>}
          <a href={`/resources/library/${item.id}?draft=1`}>Preview PDF</a>
          {Boolean(item.has_answer) && <a href={`/resources/library/${item.id}?draft=1&kind=answer`}>Preview answer</a>}
          <button type="button" disabled={busy} onClick={() => {setEditing(item); const editor=document.getElementById("resource-editor"); if(editor instanceof HTMLDetailsElement){editor.open=true;editor.scrollIntoView({block:"nearest"});}}}>Edit</button>
          <button type="button" disabled={busy} onClick={() => {
            setCoverEditing(item);
            const editor = document.getElementById('resource-cover-editor');
            if (editor instanceof HTMLDetailsElement) {
              editor.open = true;
              editor.scrollIntoView({block:'nearest'});
            }
          }}>Edit cover</button>
          <form onSubmit={event => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void perform(async () => { await post(form); return 'Publication status updated.'; });
          }} className={styles.links}>
            <input type="hidden" name="id" value={item.id}/><input type="hidden" name="version" value={item.updated_at}/>
            {item.state !== 'published' && <label><input type="checkbox" name="approved" value="yes" required/> Academic details, source and publication permission verified</label>}
            <input type="hidden" name="state" value={item.state === 'published' ? 'archived' : 'published'}/>
            <button disabled={busy}>{item.state === 'published' ? 'Archive' : 'Publish'}</button>
          </form>
        </div></TableCell>
      </TableRow>)}</TableBody></Table>}
    </section>

    <details id="resource-cover-editor" className={styles.panel}>
      <summary>Edit PDF cover</summary>
      {coverEditing ? <form key={coverEditing.id} className={styles.form} onSubmit={event => {
        event.preventDefault();
        const payload = new FormData(event.currentTarget);
        void perform(async () => {
          await post(payload);
          setCoverEditing(undefined);
          return 'PDF cover updated.';
        });
      }}>
        <p>{coverEditing.title}</p>
        <input type="hidden" name="action" value="cover"/>
        <input type="hidden" name="id" value={coverEditing.id}/>
        <input type="hidden" name="version" value={coverEditing.updated_at}/>
        <label>Document<select name="kind"><option value="paper">Question paper / Primary PDF</option>
          {Boolean(coverEditing.has_answer) && <option value="answer">Suggested answer PDF</option>}
        </select></label>
        <label>New cover (one-page PDF, up to 2 MiB)<input name="cover" type="file" accept=".pdf,application/pdf" required/></label>
        <label><input type="checkbox" name="approved" value="yes" required/> Cover approved</label>
        <button disabled={busy}>Update cover</button>
        <button type="button" onClick={() => setCoverEditing(undefined)}>Cancel</button>
      </form> : <p>Choose Edit cover on a resource to replace its first page.</p>}
    </details>

    <details id="resource-editor" className={styles.panel}>
      <summary>{editing ? 'Edit resource' : 'New resource draft'}</summary>
      {editing?.state === 'published' && <p>Saving returns this entry to draft for review and publication.</p>}
      <form key={editing?.id ?? 'new'} onSubmit={save} className={styles.form}>
        <input type="hidden" name="id" value={editing?.id ?? ''}/>
        <input type="hidden" name="version" value={editing?.updated_at ?? ''}/>
        <label>Level<select name="level" defaultValue={editing?.level ?? 'intermediate'}>{resourceLevels.map(level => <option key={level}>{level}</option>)}</select></label>
        <label>Category<select name="category" defaultValue={editing?.category}>{Object.entries(resourceCategories).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        {fields.map((field,index) => <label key={field}>{labels[index]}<input name={field} defaultValue={editing?.[field]} maxLength={240} required={required.has(field)}/></label>)}
        <label>Official source URL<input type="url" name="source_url" placeholder="https://" defaultValue={editing?.source_url ?? ''}/></label>
        <label>Related correction<select name="correction_id" defaultValue={editing?.correction_id ?? ''}><option value="">None</option>{resources.filter(item => item.id !== editing?.id).map(item => <option key={item.id} value={item.id}>{item.title} � {item.session} {item.year}</option>)}</select></label>
        <label>{editing ? 'Replacement PDF' : 'Primary PDF'}<input name="paper" type="file" accept=".pdf,application/pdf" required={!editing}/></label>
        <label>Suggested answer PDF<input name="answer" type="file" accept=".pdf,application/pdf"/></label>
        <button disabled={busy}>Save {editing ? 'changes' : 'draft'}</button>
        {editing && <button type="button" onClick={() => setEditing(undefined)}>Cancel</button>}
      </form>
    </details>
    <section className={styles.panel}>
      <h2>Bulk import</h2>
      <p>Upload a spreadsheet exported as CSV, or a JSON manifest, with the named PDFs. Imports are saved as drafts.</p>
      <a download="resource-import.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent("level,subject,year,session,category,scheme,title,paper,answer,source_url\nintermediate,Advanced Accounting,2026,May,pyq,New scheme,Advanced Accounting,paper.pdf,answer.pdf,\n")}`}>Download CSV template</a>
      <details><summary>JSON example</summary><pre>{JSON.stringify([{level:'intermediate',subject:'Advanced Accounting',year:2026,session:'May',category:'pyq',scheme:'New scheme',title:'Advanced Accounting',paper:'paper.pdf',answer:'answer.pdf'}], null, 2)}</pre></details>
      <form onSubmit={bulk} className={styles.form}>
        <label>CSV or JSON manifest<input name="manifest" type="file" accept=".csv,.json" required/></label>
        <label>PDF files<input name="pdfs" type="file" accept=".pdf,application/pdf" multiple required/></label>
        <button disabled={busy}>Import drafts</button>
      </form>
    </section>
    <section className={styles.panel}>
      <h2>Historical coverage</h2>
      <p>Initial archive window: 2012-2026. Record only confirmed expectations or mark them for verification. Use separate session labels for MTP series.</p>
      <div className={styles.form}>
        <label>Browse level<select value={coverageLevel} onChange={event => setCoverageLevel(event.target.value)}>{resourceLevels.map(level => <option key={level}>{level}</option>)}</select></label>
        <label>Browse year<input type="number" min={1900} max={2200} value={coverageYear} onChange={event => setCoverageYear(event.target.value)}/></label>
      </div>
      <details><summary>Record coverage</summary>
        <form className={styles.form} onSubmit={event => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void perform(async () => { await post(form); return 'Coverage saved.'; });
        }}>
          <input type="hidden" name="action" value="coverage"/>
          <label>Level<select name="level" defaultValue="intermediate">{resourceLevels.map(level => <option key={level}>{level}</option>)}</select></label>
          <label>Subject<input name="subject" required/></label>
          <label>Year<input name="year" type="number" min={1900} max={2200} required/></label>
          <label>Exam session or series<input name="session" required/></label>
          <label>Syllabus scheme<input name="scheme" required/></label>
          <label>Category<select name="category">{Object.entries(resourceCategories).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label>Document<select name="kind"><option value="paper">Primary document</option><option value="answer">Suggested answer</option></select></label>
          <label>Status<select name="status" defaultValue="awaiting_verification">{Object.entries(coverageStatuses).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <button disabled={busy}>Save coverage</button>
        </form>
      </details>
      {coverageRows.length ? <Table label="Material coverage" layout="scroll" scrollClassName={styles.archiveTable}><TableHeader><TableRow><TableHead scope="col">Subject</TableHead><TableHead scope="col">Attempt / scheme</TableHead><TableHead scope="col">Document</TableHead><TableHead scope="col">Coverage</TableHead></TableRow></TableHeader><TableBody>{coverageRows.map(([key,row]) => <TableRow key={key}><TableCell>{row.subject}</TableCell><TableCell>{row.session} {row.year} � {row.scheme}</TableCell><TableCell>{resourceCategories[row.category]}{row.kind === 'answer' ? ' � Answer' : ''}</TableCell><TableCell>{row.displayStatus ?? coverageStatuses[pending.has(key) && row.status==='missing' ? 'awaiting_verification' : row.status]}</TableCell></TableRow>)}</TableBody></Table> : <p>No coverage records match these filters.</p>}
    </section>
    <section className={styles.panel}>
      <h2>Version history</h2>
      {revisions.length ? <VirtualList label="Resource versions" items={revisions} itemKey={revisionKey} className="ca:m-0 ca:list-none ca:p-0" renderItem={revision => <>
        {revision.title} � {revision.state} � <time dateTime={revision.version}>{revision.version}</time>
        <div className={styles.links}>
          <a href={`/api/curated-resources/${revision.resource_id}/paper?revision=${encodeURIComponent(revision.version)}`}>Historical PDF</a>
          {Boolean(revision.has_answer) && <a href={`/api/curated-resources/${revision.resource_id}/answer?revision=${encodeURIComponent(revision.version)}`}>Historical answer</a>}
        </div>
      </>} /> : <p>Previous versions will appear after the first edit or publication change.</p>}
    </section>
  </div>;
}

