'use client';
import Link from 'next/link';

import {useDeferredValue,useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {useStudentContext} from '@/components/academic/student-context-provider';
import {Icon} from '@/components/ui/icon';
import {resourceCategories,resourceLevels,type CuratedResource} from '@/lib/resources/curated-types';
import {PdfPreview} from './pdf-preview';
import styles from './curated-library.module.css';

const categories = Object.entries(resourceCategories);
const categoryDetails = ['Exam-session papers','Mock test series','Attempt-wise revision','Modules and illustrations','Objective and case-based practice','Attempt-specific changes','Quick revision','Formula sheets and study aids'];
const icons = ['notes','target','calendar','shield','search','notes','notes','target'] as const;
const filters = ['subject','group_label','chapter','year','session','scheme'] as const;
const filterLabels = ['Subject','Group','Chapter','Year','Exam session','Syllabus scheme'];
type Kind = 'paper' | 'answer';
type Reading = {id: string; kind: Kind; page: number};
type Saved = {bookmarks: string[]; reading?: Reading};
const empty: Saved = {bookmarks: []};
const savedEvent = 'ca-curated-library-change';
const readerHistoryKey = 'caCuratedReader';
function subscribeSaved(update: () => void) {
  window.addEventListener('storage',update);
  window.addEventListener(savedEvent,update);
  return () => {
    window.removeEventListener('storage',update);
    window.removeEventListener(savedEvent,update);
  };
}
function getCachedSaved(key: string) {
  try { return localStorage.getItem(key) || ''; }
  catch { return ''; }
}
function parseSaved(value: string): Saved {
  try {
    const parsed = JSON.parse(value);
    if (parsed && Array.isArray(parsed.bookmarks)) return parsed;
  } catch { /* An empty or outdated cache starts with no bookmarks. */ }
  return empty;
}

export function CuratedLibrary({apiBase = '', initialLevel, initialCategory = ''}: {
  apiBase?: string;
  initialLevel?: string | null;
  initialCategory?: string;
}) {
  const context = useStudentContext(true);
  const storageKey = 'ca-curated-library:' + (context?.userId || 'guest');
  const [savedState,setSaved] = useState<{key: string; value: Saved}>();
  const stored = useSyncExternalStore(subscribeSaved,() => getCachedSaved(storageKey),() => '');
  const saved = savedState?.key === storageKey ? savedState.value : parseSaved(stored);
  const [rows,setRows] = useState<CuratedResource[]>();
  const [error,setError] = useState(false);
  const [refresh,setRefresh] = useState(0);
  const [level,setLevel] = useState(resourceLevels.find(item => item === initialLevel) ?? 'intermediate');
  const [category,setCategory] = useState(Object.hasOwn(resourceCategories,initialCategory) ? initialCategory : '');
  const [query,setQuery] = useState('');
  const [selection,setSelection] = useState<Record<string,string>>({});
  const [bookmarked,setBookmarked] = useState(false);
  const [visible,setVisible] = useState(24);
  const [reader,setReader] = useState<Reading>();
  const resultsPanel = useRef<HTMLElement>(null);
  const readerDialog = useRef<HTMLDialogElement>(null);
  const readerAnchor = useRef<{id: string; top: number} | null>(null);
  const term = useDeferredValue(query.trim().toLowerCase());
  const showResults = () => resultsPanel.current?.scrollIntoView({block:'start'});

  useEffect(() => {
    const controller = new AbortController();
    fetch(apiBase + '/api/curated-resources', {signal:controller.signal,credentials:'omit'})
      .then(async response => {
        if (!response.ok) throw new Error('Library unavailable');
        const data: CuratedResource[] = await response.json();
        if (!controller.signal.aborted) { setRows(data); setError(false); }
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [apiBase,refresh]);

  useEffect(() => {
    const restoreReader = (event: PopStateEvent) => {
      const reading = event.state?.[readerHistoryKey];
      setReader(reading);
      const anchor = readerAnchor.current;
      if (reading || !anchor) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const trigger = document.querySelector<HTMLElement>(`[data-curated-reader-trigger="${CSS.escape(anchor.id)}"]`);
        const container = trigger?.closest<HTMLElement>('.resource-workspace-content');
        if (!trigger || !container) return;
        trigger.focus({preventScroll: true});
        const viewport = container.getBoundingClientRect();
        const target = trigger.getBoundingClientRect();
        const top = Math.min(Math.max(anchor.top, viewport.top), viewport.bottom - target.height);
        container.scrollBy({top: target.top - top, behavior: 'instant'});
      }));
    };
    window.addEventListener('popstate', restoreReader);
    return () => window.removeEventListener('popstate', restoreReader);
  }, []);

  const readerReady = Boolean(reader && rows?.some(item => item.id === reader.id));
  useEffect(() => {
    if (!readerReady) return;
    const dialog = readerDialog.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [readerReady]);

  function openReader(reading: Reading, trigger: HTMLElement) {
    const anchorId = trigger.dataset.curatedReaderTrigger;
    readerAnchor.current = anchorId ? {id: anchorId, top: trigger.getBoundingClientRect().top} : null;
    // The reader shares the catalogue URL, so Back preserves its filters and scroll position.
    window.history.pushState({...window.history.state, [readerHistoryKey]: reading}, '');
    setReader(reading);
  }

  function closeReader() {
    if (window.history.state?.[readerHistoryKey]) window.history.back();
    else setReader(undefined);
  }

  function persist(value: Saved) {
    try {
      localStorage.setItem(storageKey,JSON.stringify(value));
      window.dispatchEvent(new Event(savedEvent));
    } catch { setSaved({key:storageKey,value}); }
  }

  const scoped = useMemo(() => (rows ?? []).filter(item => item.level === level && (!category || item.category === category)),[rows,level,category]);
  const options = useMemo(() => filters.map(key => [...new Set(scoped.map(item => String(item[key])).filter(Boolean))].sort((a,b) => key === 'year' ? Number(b)-Number(a) : a.localeCompare(b))),[scoped]);
  const results = scoped.filter(item => (!bookmarked || saved.bookmarks.includes(item.id))
    && filters.every(key => !selection[key] || String(item[key]) === selection[key])
    && [item.title,item.subject,item.chapter,item.session,item.scheme,item.applicability,String(item.year),resourceCategories[item.category]].join(' ').toLowerCase().includes(term));
  const recent = rows?.find(item => item.id === saved.reading?.id);
  const active = rows?.find(item => item.id === reader?.id);
  const source = active && reader ? `${apiBase}/api/curated-resources/${active.id}/${reader.kind}` : '';

  return <section className={styles.library}>
    <div className={styles.heading}><h1>Resource Library</h1><Link className={styles.practice} href="/resources/practice">Chapter practice</Link><button type="button" aria-pressed={bookmarked} onClick={() => {setBookmarked(!bookmarked);setVisible(24);showResults();}}>Bookmarks</button></div>
    <input className={styles.search} type="search" aria-label="Search papers, subjects and chapters" placeholder="Search papers, subjects, chapters" value={query} onKeyDown={event => {if(event.key==='Enter')showResults();}} onChange={event => {setQuery(event.target.value);setVisible(24);}}/>
    <div className={styles.pills} aria-label="CA level">
      {resourceLevels.map(item => <button type="button" className={styles.pill} key={item} aria-pressed={level === item} onClick={() => {setLevel(item);setSelection({});setVisible(24);}}>{item}</button>)}
    </div>
    {recent && saved.reading && <section className={styles.resume} aria-label="Continue studying">
      <h2>Continue studying</h2>
      <button type="button" data-curated-reader-trigger="resume" onClick={event => {if (saved.reading) openReader(saved.reading,event.currentTarget);}}>
        <span className={styles.sticker} aria-hidden="true"><Icon name="notes" size={18}/></span>
        <span><strong>{recent.title}</strong><span className={styles.tileDetail}>Page {saved.reading.page}</span></span>
      </button>
    </section>}
    <h2>Browse resources</h2>
    <div className={styles.grid}>{categories.map(([key,label],index) => <button type="button" className={styles.tile} key={key} aria-pressed={category === key} onClick={() => {setCategory(category === key ? '' : key);setSelection({});setVisible(24);showResults();}}>
      <span className={styles.sticker}><Icon name={icons[index]} size={18}/></span><strong>{label}</strong><span className={styles.tileDetail}>{categoryDetails[index]}</span>
    </button>)}</div>
    <section ref={resultsPanel} className={styles.panel}>
      <h2>{bookmarked ? 'Bookmarked resources' : 'Published resources'}</h2>
      <div className={styles.form}>
        {filters.map((key,index) => <label key={key}>{filterLabels[index]}<select value={selection[key] ?? ''} onChange={event => {setSelection({...selection,[key]:event.target.value});setVisible(24);}}>
          <option value="">All</option>{options[index].map(value => <option key={value}>{value}</option>)}
        </select></label>)}
      </div>
      {error ? <p role="status">Connect to load the published library. <button type="button" onClick={() => {setError(false);setRefresh(refresh+1);}}>Retry</button></p>
        : !rows ? <p role="status">Loading resources...</p> : !results.length && <p>{bookmarked ? 'No bookmarked resources match these filters.' : rows.length ? 'No resources match these filters.' : 'Published papers and study material will appear here.'}</p>}
      {results.slice(0,visible).map(item => <article key={item.id} className={styles.result}>
        <strong>{item.title}</strong>
        <p>{[item.subject,item.group_label,item.chapter,item.year,item.session,item.scheme,item.applicability].filter(Boolean).join(' / ')}</p>
        <div className={styles.links}>
          <button type="button" data-curated-reader-trigger={`paper:${item.id}`} onClick={event => openReader({id:item.id,kind:'paper',page:1},event.currentTarget)}>Open PDF</button>
          {Boolean(item.has_answer) && <button type="button" data-curated-reader-trigger={`answer:${item.id}`} onClick={event => openReader({id:item.id,kind:'answer',page:1},event.currentTarget)}>Suggested answer</button>}
          <button type="button" aria-pressed={saved.bookmarks.includes(item.id)} onClick={() => persist({...saved,bookmarks:saved.bookmarks.includes(item.id) ? saved.bookmarks.filter(id => id !== item.id) : [...saved.bookmarks,item.id]})}>Bookmark</button>
        </div>
      </article>)}
      {results.length > visible && <button type="button" onClick={() => setVisible(visible+24)}>Show more resources</button>}
    </section>
    {active && reader && <dialog ref={readerDialog} aria-label={active.title} className={styles.reader} onCancel={event => {event.preventDefault();closeReader();}}>
      <PdfPreview source={source} title={active.title} initialPage={reader.page}
        onReadingPage={page => persist({...saved,reading:{...reader,page}})}
        close={<button type="button" autoFocus onClick={closeReader}>Close reader</button>}
        actions={<a href={source}>Open original PDF</a>}/>
    </dialog>}
  </section>;
}

