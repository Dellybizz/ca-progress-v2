'use client';

import {useState, type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import {resourceCategories, resourceLevels, type CuratedResource} from '@/lib/resources/curated-types';
import styles from './curated-library.module.css';

type Entry = CuratedResource & {state: string; updated_at: string};
const fields = ['title','subject','group_label','chapter','year','session','scheme','applicability'] as const;
const labels = ['Title','Subject','Group','Chapter','Year','Exam session or series','Syllabus scheme','Applicability / assessment year'];
const required = new Set(['title','subject','year','session','scheme']);

export function CuratedResourceAdmin({resources}: {resources: Entry[]}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Entry>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [expected, setExpected] = useState('');
  const expectedLines = expected.split('\n').map(line => line.trim()).filter(Boolean);
  const missing = expectedLines.filter(line => {
    const [level, subject, year, session, category] = line.toLowerCase().split('|').map(value => value.trim());
    return !resources.some(item => item.state === 'published' && item.level === level && item.subject.toLowerCase() === subject
      && String(item.year) === year && item.session.toLowerCase() === session && item.category === category);
  });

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
      if (!(manifest instanceof File)) throw new Error('Choose a JSON manifest.');
      const rows: unknown = JSON.parse(await manifest.text());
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
          for (const key of [...fields, 'level', 'category']) payload.set(key, String(row[key] ?? ''));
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

  return <main className={styles.library}>
    <h1>Resource manager</h1>
    <p role="status" className={styles.status}>{status}</p>
    <section className={styles.panel}>
      <h2>{editing ? 'Edit resource' : 'New resource draft'}</h2>
      {editing?.state === 'published' && <p>Saving returns this entry to draft for review and publication.</p>}
      <form key={editing?.id ?? 'new'} onSubmit={save} className={styles.form}>
        <input type="hidden" name="id" value={editing?.id ?? ''}/>
        <input type="hidden" name="version" value={editing?.updated_at ?? ''}/>
        <label>Level<select name="level" defaultValue={editing?.level ?? 'intermediate'}>{resourceLevels.map(level => <option key={level}>{level}</option>)}</select></label>
        <label>Category<select name="category" defaultValue={editing?.category}>{Object.entries(resourceCategories).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        {fields.map((field,index) => <label key={field}>{labels[index]}<input name={field} defaultValue={editing?.[field]} maxLength={240} required={required.has(field)}/></label>)}
        <label>{editing ? 'Replacement PDF' : 'Primary PDF'}<input name="paper" type="file" accept=".pdf,application/pdf" required={!editing}/></label>
        <label>Suggested answer PDF<input name="answer" type="file" accept=".pdf,application/pdf"/></label>
        <button disabled={busy}>Save {editing ? 'changes' : 'draft'}</button>
        {editing && <button type="button" onClick={() => setEditing(undefined)}>Cancel</button>}
      </form>
    </section>
    <section className={styles.panel}>
      <h2>Bulk import</h2>
      <p>Use a JSON array and select the referenced PDFs. Every imported resource starts as a draft.</p>
      <pre>{JSON.stringify([{level:'intermediate',subject:'Advanced Accounting',year:2026,session:'May',category:'pyq',scheme:'New scheme',title:'Advanced Accounting',paper:'paper.pdf',answer:'answer.pdf'}], null, 2)}</pre>
      <form onSubmit={bulk} className={styles.form}>
        <label>JSON manifest<input name="manifest" type="file" accept=".json" required/></label>
        <label>PDF files<input name="pdfs" type="file" accept=".pdf,application/pdf" multiple required/></label>
        <button disabled={busy}>Import drafts</button>
      </form>
    </section>
    <section className={styles.panel}>
      <h2>Coverage</h2>
      <p>{resources.filter(item => item.state === 'published').length} published / {resources.filter(item => item.state === 'published' && !item.has_answer && ['pyq','mtp','rtp'].includes(item.category)).length} published papers without answers</p>
      <label>Expected papers, one per line <textarea value={expected} onChange={event => setExpected(event.target.value)} placeholder="intermediate | Advanced Accounting | 2026 | May | pyq"/></label>
      {expectedLines.length > 0 && <><p>{missing.length} of {expectedLines.length} expected entries missing</p><ul>{missing.map((line,index) => <li key={index}>{line}</li>)}</ul></>}
    </section>
    <section className={styles.panel}>
      <h2>Catalog entries</h2>
      {resources.map(item => <article key={item.id} className={styles.result}>
        <strong>{item.title}</strong> <span>{item.state}</span>
        <p>{item.level} / {item.subject} / {item.year} / {item.session} / {item.scheme}</p>
        <div className={styles.links}>
          <a href={`/resources/library/${item.id}?draft=1`}>Preview PDF</a>
          {Boolean(item.has_answer) && <a href={`/resources/library/${item.id}?draft=1&kind=answer`}>Preview answer</a>}
          <button type="button" disabled={busy} onClick={() => setEditing(item)}>Edit</button>
          <form onSubmit={event => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void perform(async () => { await post(form); return 'Publication status updated.'; });
          }} className={styles.links}>
            <input type="hidden" name="id" value={item.id}/><input type="hidden" name="version" value={item.updated_at}/>
            {item.state !== 'published' && <label><input type="checkbox" name="approved" value="yes" required/> Approved for publication</label>}
            <input type="hidden" name="state" value={item.state === 'published' ? 'archived' : 'published'}/>
            <button disabled={busy}>{item.state === 'published' ? 'Archive' : 'Publish'}</button>
          </form>
        </div>
      </article>)}
    </section>
  </main>;
}
