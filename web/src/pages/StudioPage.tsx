import { useState, useRef, useMemo, useEffect, type FormEvent, type ReactNode } from 'react';
import { ArrowUpRight, Download, FileText, FileVideo, Languages, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Footer, SiteHeader } from '@/components/shell';
import { Button } from '@/components/ui/button';
import { LessonPage } from './LessonPage';
import { type Course, LIMIT, readLibrary, saveLibrary, asCourse, toLesson, backup, dictionary } from '@/lib/studio';
import { parseTimedText, coalesceSentencePairs, pairCues, formatTime } from '@/lib/subtitles.mjs';
import { lessonHref } from '@/lib/progress';

function sourceFromHash() {
  if (!location.hash.startsWith('#source=')) return '';
  try { return decodeURIComponent(location.hash.slice(8)); } catch { return ''; }
}
function selectedId() {
  const old = location.hash.startsWith('#lesson=') ? new URLSearchParams(location.hash.slice(1)) : null;
  return old?.get('lesson') || new URLSearchParams(location.search).get('lesson');
}

function Reader({course, file}: {course:Course; file?:File}) {
  const attach = useRef<HTMLInputElement>(null);
  const [media,setMedia] = useState(file);
  const [url,setUrl] = useState('');
  const [dict,setDict] = useState<Awaited<ReturnType<typeof dictionary>>>();
  useEffect(() => {
    let alive = true;
    dictionary().then(d => { if (alive) setDict(d); }).catch(() => {
      if (alive) { toast.warning('Wörterbuch nicht verfügbar. Du kannst eigene Bedeutungen eintragen.'); setDict({}); }
    });
    const onAttach = () => attach.current?.click();
    window.addEventListener('dd-reattach', onAttach);
    return () => { alive = false; window.removeEventListener('dd-reattach', onAttach); };
  }, []);
  useEffect(() => {
    if (!media) return;
    const blob = URL.createObjectURL(media);
    setUrl(blob);
    return () => URL.revokeObjectURL(blob);
  }, [media]);
  const lesson = useMemo(() => dict && toLesson(course, url, !!media?.type.startsWith('audio/'), dict), [course, url, media, dict]);
  return <>
    <input ref={attach} type="file" accept="audio/*,video/*" hidden aria-label="Lokales Medium" onChange={e => setMedia(e.target.files?.[0] ?? media)} />
    {lesson && <LessonPage lesson={lesson} />}
  </>;
}

function FileField({id, label, icon, accept,required=false}: {id:string;label:string;icon:ReactNode;accept:string;required?:boolean}) {
  const [name,setName] = useState('');
  return <label className="relative flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line-2 p-4 hover:bg-surface/60 focus-within:ring-2 focus-within:ring-ring">
    <input type="file" name={id} id={id} required={required} accept={accept} aria-label={label} onChange={e=>setName(e.target.files?.[0]?.name || '')} className="absolute inset-0 w-full cursor-pointer opacity-0" />
    {icon}
    <span className="min-w-0"><span className="block text-sm">{label}</span>
      <span className="block truncate text-xs text-muted">{name || (required ? 'SRT / WebVTT' : 'Optional')}</span>
    </span>
  </label>;
}

async function small(file:File|null,limitMB=2) {
  if (!file?.size) return '';
  if (file.size > limitMB*1024*1024) throw new Error('Maximale Dateigröße: '+limitMB+' MB.');
  return file.text();
}

function load() {
  try { return {courses:readLibrary(),error:''}; }
  catch (e) { return {courses:[],error:(e as Error).message}; }
}

export function StudioPage() {
  const [{courses,error}, setLibrary] = useState(load);
  const [id,setId] = useState(selectedId);
  const [draft,setDraft] = useState<{batch:Course[];file?:File}>();
  const [problem,setProblem] = useState('');
  const [busy,setBusy] = useState(false);
  const selected = useMemo(() => {
    const stored = courses.find(c=>c.id === id);
    if (!stored) return;
    try { return asCourse(stored); } catch { return; }
  },[courses,id]);
  const source = sourceFromHash();
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onBack = () => { setDraft(undefined); setId(selectedId()); setLibrary(load()); };
    window.addEventListener('popstate',onBack);
    return () => window.removeEventListener('popstate',onBack);
  },[]);
  useEffect(() => { if (!selected) document.title = 'Studio — Deutsch Daily'; }, [selected]);
  useEffect(() => { if (draft && !selected) preview.current?.scrollIntoView({block:'nearest'}); }, [draft,selected]);

  async function prepare(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true); setProblem(''); setDraft(undefined);
    try {
      const de = parseTimedText(await small(data.get('subtitle-de') as File));
      if (!de.length) throw new Error('Keine gültigen Untertitel gefunden.');
      const zh = await small(data.get('subtitle-zh') as File);
      const cues = coalesceSentencePairs(pairCues(de,zh));
      const file = data.get('media-file') as File;
      const course = asCourse({title:String(data.get('title')),cues,sourceUrl:String(data.get('source')),mediaUrl:String(data.get('media')),mediaName:file?.name});
      setDraft({batch:[course],file:file?.size ? file : undefined});
    } catch (e) { setProblem((e as Error).message); }
    finally { setBusy(false); }
  }

  async function restore(file: File) {
    setProblem(''); setDraft(undefined); setBusy(true);
    try {
      const raw = JSON.parse(await small(file,12));
      const batch = (Array.isArray(raw) ? raw : [raw]).map(value=>asCourse(value,true));
      if (!batch.length || batch.length > LIMIT) throw new Error();
      setDraft({batch});
    } catch { setProblem('Keine gültige Studio-Sicherung. Bitte prüfe die Datei und Zeitmarken.'); }
    finally { setBusy(false); }
  }

  function commit(next:Course[]) {
    try {
      saveLibrary(next,courses);
      setLibrary({courses:next,error:''}); setProblem('');
      return true;
    } catch(e) { setProblem((e as Error).message); return false; }
  }
  function save() {
    if (!draft || !commit([...draft.batch,...courses])) return;
    if (draft.batch.length === 1) {
      const course = draft.batch[0];
      history.pushState(null,'',lessonHref('local-'+course.id));
      setId(course.id);
      window.scrollTo(0,0);
    } else {
      toast.success('Lektionen importiert');
      setDraft(undefined);
    }
  }
  if (selected) return <Reader key={selected.id} course={selected} file={draft?.batch[0].id === id ? draft.file : undefined}/>;
  const full = courses.length + (draft?.batch.length || 1) > LIMIT;
  return <>
    <SiteHeader active="studio"/>
    <main className="dd-container pb-28 pt-12 sm:pt-20">
      <div className="flex flex-wrap items-end justify-between gap-5 border-b border-line pb-8">
        <h1 className="dd-page-heading">Studio</h1>
        <Button asChild variant="outline"><a href="open.html">Link öffnen <ArrowUpRight/></a></Button>
      </div>
      {(error || problem || id) && <p role="alert" className="sticky top-14 z-10 bg-bg py-4 text-danger">{error || problem || 'Diese Lektion ist auf diesem Gerät nicht verfügbar.'}</p>}
      <div className="mt-9 grid gap-12 lg:grid-cols-[1.25fr_1fr] lg:gap-24">
        <section>
          <h2 className="font-serif text-[34px] leading-tight">Eigene Lektion</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">Untertitel bleiben in diesem Browser. Lokale Medien werden nicht hochgeladen und müssen nach dem Neuladen erneut geöffnet werden.</p>
          <form onSubmit={prepare} onChange={()=>{setDraft(undefined); setProblem('');}} className="mt-6 grid gap-4">
            <label className="grid min-w-0 gap-2 text-sm">Titel<input id="course-title" className="dd-input" name="title" placeholder="Meine Lektion" maxLength={120} required /></label>
            <FileField id="media-file" label="Video oder Audio" icon={<FileVideo className="size-5 shrink-0 text-muted"/>} accept="audio/*,video/*" />
            <div className="grid gap-3 sm:grid-cols-2">
              <FileField id="subtitle-de" label="Deutsch" icon={<FileText className="size-5 shrink-0 text-muted"/>} accept=".srt,.vtt" required />
              <FileField id="subtitle-zh" label="中文 · SRT / VTT / TXT" icon={<Languages className="size-5 shrink-0 text-muted"/>} accept=".srt,.vtt,.txt" />
            </div>
            <details open={!!source} className="text-sm text-fg-2">
              <summary className="cursor-pointer">Externe Medien und Quelle</summary>
              <label className="mt-4 grid gap-1">Quelle oder YouTube<input name="source" type="url" defaultValue={source} placeholder="https://…" className="dd-input"/></label>
              <label className="mt-4 grid gap-1">Direkter Medienlink<input name="media" type="url" defaultValue={/\.(mp4|webm|mp3|m4a|ogg|wav)([?#]|$)/i.test(source) ? source : ''} placeholder="https://…" className="dd-input"/></label>
            </details>
            <label className="flex gap-2 text-sm text-fg-2"><input id="rights" required type="checkbox" className="accent-accent"/>Ich darf diese Medien und Untertitel verwenden.</label>
            <Button className="justify-self-start" type="submit" disabled={busy || !!error}>Vorschau</Button>
          </form>
          {draft && <div ref={preview} className="dd-panel mt-6 scroll-mb-24 p-5">
            <h3 className="mb-3 font-serif text-2xl">Vorschau</h3>
            {draft.batch.map(c=><div key={c.id} className="mb-3 break-words text-sm">
              <p>{c.title} · {formatTime(c.cues[c.cues.length-1].end)}</p>
              <p className="mt-1 text-xs text-muted">{c.cues.length} Sätze · {c.cues.filter(cue=>cue.zh).length} mit Übersetzung</p>
              {(c.mediaUrl || c.sourceUrl) && <p className="mt-2 break-all text-xs text-muted">Externe Quelle · {c.mediaUrl || c.sourceUrl}</p>}
              {draft.batch.length===1 && c.cues.slice(0,3).map((s,i)=><div className="mt-3 border-t border-line pt-3" key={i}>{s.de}<p lang="zh-CN" className="text-muted">{s.zh}</p></div>)}
            </div>)}
            <div className="flex flex-wrap gap-2">
              <Button id="save-course" variant="accent" disabled={full || !!error} onClick={save}>{draft.batch.length === 1 ? 'Speichern & öffnen' : 'Importieren'}</Button>
              <Button variant="ghost" onClick={()=>setDraft(undefined)}>Abbrechen</Button>
            </div>
          </div>}
        </section>
        <section>
          <div className="flex items-center justify-between gap-3"><h2 className="font-serif text-[34px] leading-tight">Meine Lektionen</h2><span className="dd-kicker">{courses.length} / {LIMIT}</span></div>
          <div className="my-5 flex flex-wrap gap-2">
            <label className="relative inline-flex cursor-pointer items-center gap-2 rounded-full border border-line-2 px-4 py-2 text-sm hover:bg-surface-2 focus-within:ring-2 focus-within:ring-ring">
              <Upload className="size-4"/>JSON importieren
              <input id="import-course" type="file" accept=".json,application/json" className="absolute inset-0 w-full cursor-pointer opacity-0" disabled={busy||!!error} onChange={e=>{const file=e.target.files?.[0]; if(file) void restore(file); e.target.value='';}} />
            </label>
            {courses.length>0 && <Button variant="ghost" onClick={()=>backup(courses)}><Download/>Alle sichern</Button>}
          </div>
          {full && <p role="alert" className="mb-4 text-sm text-fg-2">Maximal 20 Lektionen. Bitte sichere und lösche zuerst eine ältere Lektion. Nichts wird automatisch ersetzt.</p>}
          {!courses.length && !error && <p className="border-t border-line py-6 text-sm text-muted">Deine gespeicherten Lektionen erscheinen hier.</p>}
          {courses.map(c=><div className="flex items-center gap-1 border-t border-line py-4" key={c.id}>
            <a className="min-w-0 flex-1 hover:text-accent" href={lessonHref('local-'+c.id)}>
              <span className="block truncate">{c.title}</span><span className="text-xs text-muted">{c.cues.length} Sätze</span>
            </a>
            <Button variant="ghost" size="icon" aria-label={'Exportieren · '+c.title} onClick={()=>backup(c)}><Download/></Button>
            <Button variant="ghost" size="icon" aria-label={'Löschen · '+c.title} onClick={()=>{
              if (confirm('„'+c.title+'“ von diesem Gerät löschen? Sichere die Lektion vorher als JSON.')) commit(courses.filter(course=>course.id!==c.id));
            }}><Trash2/></Button>
          </div>)}
        </section>
      </div>
    </main>
    <Footer/>
  </>;
}
