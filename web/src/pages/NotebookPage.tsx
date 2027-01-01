import * as Dialog from '@radix-ui/react-dialog';
import { ArrowUpRight, Bookmark, ListChecks, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Footer, SiteHeader } from '@/components/shell';
import { Button } from '@/components/ui/button';
import { NotebookTools } from '@/features/lesson/NotebookTools';
import { Pronounce } from '@/features/lesson/Pronounce';
import { WordEditor } from '@/features/lesson/WordEditor';
import type { CatalogItem } from '@/lib/data';
import { lessonHref } from '@/lib/progress';
import { useNotebook, useSentences, type Word } from '@/lib/store';
import { cn } from '@/lib/utils';

function Modal({ title, children, close }: { title: string; children: React.ReactNode; close: () => void }) {
  return (
    <Dialog.Root open onOpenChange={open => { if (!open) close(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[var(--scrim)] backdrop-blur-sm" />
        <Dialog.Content aria-describedby={undefined} className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[min(500px,calc(100%-24px))] -translate-1/2 overflow-y-auto rounded-[24px] border border-line-2 bg-surface p-5 shadow-[var(--shadow)] sm:p-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <Dialog.Title className="font-serif text-3xl">{title}</Dialog.Title>
            <Dialog.Close asChild><Button size="icon-sm" variant="ghost" aria-label="Schließen"><X /></Button></Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Empty({ sentence, filtered, reset }: { sentence: boolean; filtered: boolean; reset: () => void }) {
  return (
    <section className="dd-panel flex flex-col items-center px-5 py-14 text-center sm:py-20">
      <svg viewBox="0 0 170 114" aria-hidden className="mb-5 w-36 text-accent">
        <g transform="rotate(-16 88 64)" fill="var(--surface)" stroke="var(--line-2)">
          <rect x="17" y="12" width="103" height="76" rx="10" />
          <path d="M32 33h50M32 43h73M32 53h73M32 63h64" />
        </g>
        <g transform="rotate(8 95 60)">
          <rect x="42" y="23" width="110" height="77" rx="10" fill="var(--surface)" stroke="var(--line-2)" />
          <path d="M124 23v27l8-6 8 6V23Z" fill="currentColor" />
          <path d="M56 74h76M56 83h58" stroke="var(--line-2)" strokeWidth="2" strokeLinecap="round" />
          <text x="55" y="62" className="fill-fg font-serif text-[32px] italic">Ää</text>
        </g>
      </svg>
      <h2 className="font-serif text-4xl">{filtered ? 'Keine Treffer' : sentence ? 'Deine Lieblingssätze' : 'Dein erster Eintrag'}</h2>
      <p className="mt-3 max-w-sm text-pretty text-sm leading-relaxed text-muted">
        {filtered ? 'Versuche einen anderen Suchbegriff oder ändere deine Filter.' :
          sentence ? 'Tippe neben einem Satz auf das Lesezeichen. Hier kannst du ihn später wieder aufrufen.' :
            'Tippe in einer Lektion auf ein Wort und wähle „Merken“. Das Beispiel bleibt bei deiner Karte.'}
      </p>
      {filtered ? <Button className="mt-6" variant="outline" onClick={reset}>Filter löschen</Button> :
        <Button className="mt-6" asChild><a href="archive.html">Zum Archiv <ArrowUpRight /></a></Button>}
    </section>
  );
}

function Origin({ slug, date, index, topic, available, createdAt }: {
  slug?: string; date: string; index?: number; topic?: string; available: Set<string>; createdAt: number;
}) {
  const id = slug || date;
  const label = [date, topic].filter(Boolean).join(' · ');
  if (!id || !available.has(id)) return label ? <span className="text-xs text-muted">{label}</span> : null;
  return (
    <a className="inline-flex items-center gap-1 text-xs text-muted transition hover:text-fg" href={lessonHref(id, index, createdAt)}>
      {label || 'Lektion'}<ArrowUpRight aria-label="In der Lektion öffnen" className="size-3.5 shrink-0" />
    </a>
  );
}

function availableLessons(items: CatalogItem[]) {
  const available = new Set(items.map(item => item.slug));
  try {
    const local = JSON.parse(localStorage.getItem('dd-local-lessons-v1') || '[]');
    if (Array.isArray(local)) for (const l of local) if (l?.id) available.add('local-' + l.id);
  } catch { /* Local lessons may be unavailable. Keep their saved examples readable. */ }
  return available;
}

export function NotebookPage({ items }: { items: CatalogItem[] }) {
  const { words, remove } = useNotebook();
  const { sentences, toggle } = useSentences();
  const [sentence, setSentence] = useState(location.hash === '#sentences');
  const [query, setQuery] = useState('');
  const [origin, setOrigin] = useState('');
  const [pos, setPos] = useState('');
  const [editing, setEditing] = useState<Word | 'new' | null>(null);
  const [selected, setSelected] = useState<string[] | null>(null);
  const available = useMemo(() => availableLessons(items), [items]);

  function reset() {
    setQuery('');
    setOrigin('');
    setPos('');
    setSelected(null);
  }
  useEffect(() => {
    document.title = 'Merkliste — Deutsch Daily';
    const onHash = () => { setSentence(location.hash === '#sentences'); reset(); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const needle = query.trim().toLowerCase();
  const matches = (...parts: (string | undefined)[]) => parts.join(' ').toLowerCase().includes(needle);
  const source = (v: { slug?: string; date: string }) => v.slug || v.date || 'manual';
  const labels = new Map<string, string>();
  for (const item of sentence ? sentences : words) {
    const id = source(item);
    labels.set(id, id === 'manual' ? 'Eigene Wörter' : id.startsWith('local-') ? item.topic || 'Studio' : item.date);
  }
  const sources = [...labels].sort((a, b) => b[1].localeCompare(a[1]));
  const partsOfSpeech = [...new Set(words.map(w => w.pos).filter(Boolean))].sort();
  const filtered = words.filter(w => (!origin || source(w) === origin) && (!pos || w.pos === pos)
    && matches(w.word, w.zh, w.example, w.exampleZh, w.date, w.topic));
  const excerpts = sentences.filter(s => (!origin || source(s) === origin) && matches(s.de, s.zh, s.date, s.topic));
  const subset = selected ? filtered.filter(w => selected.includes(w.key)) : filtered;
  const cards: Word[] = sentence ? excerpts.map(s => ({
    key: 'sentence:' + s.slug + ':' + s.index, word: s.de, zh: s.zh, pos: '',
    example: '', exampleZh: '', date: s.date, topic: s.topic || '',
    source: 'sentence', createdAt: s.createdAt, manual: false,
  })) : subset;
  const keys = subset.map(w => w.key);
  const count = sentence ? sentences.length : words.length;

  return (
    <>
      <SiteHeader active="notebook" />
      <main className="dd-container [overflow-wrap:anywhere] pb-20 pt-9 sm:pt-14">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <h1 className="dd-page-heading">Merkliste</h1>
            <p className="mt-3 text-sm text-muted">In diesem Browser gespeichert</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!sentence && <Button variant="outline" className="h-10" onClick={() => setEditing('new')}><Plus />Wort</Button>}
            <NotebookTools words={cards} showAnki={count > 0} sentence={sentence} />
          </div>
        </div>

        <nav className="mb-6 mt-9 flex gap-7 border-b" aria-label="Einträge">
          {[['Wörter', words.length, '#words'], ['Sätze', sentences.length, '#sentences']].map(([label, total, hash]) => {
            const active = sentence === (hash === '#sentences');
            return (
              <a key={hash} href={String(hash)} aria-current={active ? 'page' : undefined}
                className={cn('-mb-px flex items-center gap-2 border-b-2 pb-3 text-sm font-medium', active ? 'border-accent' : 'border-transparent text-muted hover:text-fg')}>
                {label}<span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs tabular">{total}</span>
              </a>
            );
          })}
        </nav>

        {count > 0 && (
          <div className={cn("mb-5 flex flex-wrap items-center gap-2", !sentence && "max-md:grid max-md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]")}>
            <label className="relative min-w-0 flex-1 max-md:col-span-2 max-md:basis-full md:min-w-52">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input type="search" aria-label="Merkliste durchsuchen" className="dd-input w-full pl-10" placeholder="Deutsch oder Chinesisch" value={query} onChange={e => setQuery(e.target.value)} />
            </label>
            <select className="dd-input max-w-full max-md:flex-1 md:max-w-56" aria-label="Lektion" value={origin} onChange={e => setOrigin(e.target.value)}>
              <option value="">Alle Lektionen</option>
              {sources.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
            </select>
            {!sentence && (
              <>
                <select className="dd-input max-w-full max-md:col-span-2 max-md:px-2 max-md:flex-1 md:max-w-44" aria-label="Wortart" value={pos} onChange={e => setPos(e.target.value)}>
                  <option value="">Wortart</option>
                  {partsOfSpeech.map(p => <option key={p}>{p}</option>)}
                </select>
                <Button className="max-md:col-start-3 max-md:row-start-1" aria-label="Auswählen" title="Auswählen" variant={selected ? 'default' : 'outline'} size="icon" aria-pressed={!!selected} onClick={() => setSelected(selected ? null : [])}>
                  <ListChecks />
                </Button>
              </>
            )}
          </div>
        )}

        {!sentence && selected && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setSelected(keys.length === filtered.length ? [] : filtered.map(w => w.key))}>
              {keys.length === filtered.length ? 'Keine' : 'Alle'} · {keys.length}
            </Button>
            <Button size="sm" variant="ghost" className="text-danger" disabled={!keys.length} onClick={() => {
              if (confirm(keys.length + ' Einträge löschen?')) { remove(keys); setSelected(null); }
            }}><Trash2 />Löschen</Button>
          </div>
        )}

        {!(sentence ? excerpts.length : filtered.length) ? <Empty sentence={sentence} filtered={count > 0} reset={reset} /> : (
          <ul className="divide-y border-y [overflow-wrap:anywhere]">
            {sentence ? excerpts.map(s => (
              <li key={s.slug + ':' + s.index} className="flex gap-4 py-6">
                <div className="flex-1 space-y-2">
                  <p lang="de" className="text-lg font-medium">{s.de}</p>
                  <p className="text-sm text-fg-2">{s.zh}</p>
                  <Origin {...s} available={available} />
                </div>
                <div className="flex">
                  <Pronounce text={s.de} />
                  <Button size="icon-sm" variant="ghost" aria-label="Satz entfernen" onClick={() => toggle(s)}><Bookmark className="fill-accent text-accent" /></Button>
                </div>
              </li>
            )) : filtered.map(w => (
              <li key={w.key} className="flex items-start gap-3 py-5">
                {selected && <input type="checkbox" className="mt-2 size-4 shrink-0 accent-[var(--accent)]" checked={selected.includes(w.key)} aria-label={w.word}
                  onChange={e => setSelected(e.target.checked ? [...selected, w.key] : selected.filter(k => k !== w.key))} />}
                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] sm:gap-8">
                  <div>
                    <div className="flex items-start gap-1">
                      <p lang="de" className="font-serif text-3xl leading-tight">{w.word}</p>
                      <Pronounce text={w.word.split(',')[0]} />
                    </div>
                    <p className="mt-1 text-sm text-fg-2">{w.pos && <span className="mr-2 text-xs text-muted">{w.pos}</span>}{w.zh}</p>
                  </div>
                  <div className="space-y-1 text-sm leading-relaxed">
                    {w.example && <p lang="de" className="text-fg-2">{w.example}</p>}
                    {w.exampleZh && <p className="text-muted">{w.exampleZh}</p>}
                    <Origin {...w} available={available} />
                  </div>
                </div>
                {!selected && (
                  <div className="flex max-[400px]:flex-col">
                    <Button size="icon-sm" variant="ghost" title="Bearbeiten" aria-label="Bearbeiten" onClick={() => setEditing(w)}><Pencil /></Button>
                    <Button size="icon-sm" variant="ghost" title="Löschen" aria-label="Löschen" className="hover:text-danger" onClick={() => remove([w.key])}><Trash2 /></Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {count > 0 && <p className="mt-7 text-xs text-muted">Mit „Als JSON sichern“ kannst du deine gesamte Merkliste mitnehmen.</p>}
      </main>
      <Footer />
      {editing && <Modal title={editing === 'new' ? 'Neues Wort' : 'Bearbeiten'} close={() => setEditing(null)}>
        <WordEditor editing={editing} close={() => setEditing(null)} />
      </Modal>}
    </>
  );
}
