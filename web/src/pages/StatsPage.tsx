import { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { SiteHeader, Footer } from '@/components/shell';
import { ProgressLine } from '@/components/catalog';
import { Button } from '@/components/ui/button';
import { useNotebook } from '@/lib/store';
import { readActivity, lessonHref } from '@/lib/progress';
import { recentLessons, useCatalog } from '@/lib/catalog';
import { cn, deDate } from '@/lib/utils';
import type { CatalogItem } from '@/lib/data';

const dayKey = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,10);

function timeLabel(seconds: number) {
  if (seconds < 60) return Math.floor(seconds) + ' s';
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min';
}

export function StatsPage({ items }: { items: CatalogItem[] }) {
  const { progress } = useCatalog();
  const words = useNotebook(s => s.words);
  const list = recentLessons(items, progress);
  const [activity, setActivity] = useState(readActivity);
  const [offset,setOffset] = useState(0);
  const [detail,setDetail] = useState('');
  useEffect(() => {
    const refresh = () => setActivity(readActivity());
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener('pageshow',refresh); window.removeEventListener('storage',refresh); };
  }, []);
  const today = new Date();
  const day = dayKey(today);
  const year = today.getFullYear(), month = today.getMonth() + offset;
  const first = new Date(year, month, 1);
  const dates = Array.from({length: new Date(year, month+1, 0).getDate()}, (_,i) => dayKey(new Date(year, month, i+1)));
  const selected = detail || (offset === 0 ? day : dates[0]);
  const cursor = new Date();
  if (!activity[day]) cursor.setDate(cursor.getDate()-1);
  let streak = 0;
  while (activity[dayKey(cursor)] > 0) { streak++; cursor.setDate(cursor.getDate()-1); }
  const entries = Object.values(progress).filter(Boolean);
  const measures = [
    ['Hörzeit', timeLabel(Object.values(activity).reduce((sum,v)=>sum+v,0))],
    ['Tage in Folge', streak],
    ['Abgeschlossen', entries.filter(p => p.completed).length],
    ['Sätze bearbeitet', entries.reduce((sum,p)=>sum+(p.visited?.length || 0),0)],
    ['Wörter gemerkt', words.length],
  ];
  return <>
    <SiteHeader active="stats"/>
    <main className="dd-container pb-24 pt-12 sm:pt-20">
      <h1 className="dd-page-heading">Fortschritt</h1>
      <dl className="my-10 grid grid-cols-2 gap-6 border-y border-line py-7 sm:grid-cols-3 lg:grid-cols-5">
        {measures.map(([title,value])=><div key={title}>
          <dt className="dd-kicker">{title}</dt><dd className="mt-2 font-serif text-[42px] leading-tight">{value}</dd>
        </div>)}
      </dl>
      <div className="grid gap-14 lg:grid-cols-[minmax(320px,5fr)_7fr] lg:gap-20">
        <section>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-serif text-3xl">{first.toLocaleDateString('de-DE',{month:'long',year:'numeric'})}</h2>
            <div className="flex gap-2">
              <Button variant="ghost" size="icon" aria-label="Voriger Monat" onClick={()=>{setOffset(offset-1); setDetail('');}}><ChevronLeft/></Button>
              <Button variant="ghost" size="icon" aria-label="Nächster Monat" disabled={!offset} onClick={()=>{setOffset(offset+1); setDetail('');}}><ChevronRight/></Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-y-2 text-center">
            {['Mo','Di','Mi','Do','Fr','Sa','So'].map(d=><span key={d} className="dd-kicker py-1">{d}</span>)}
            {dates.map((d,i)=><button key={d} type="button" disabled={d>day} aria-pressed={d===selected}
              style={{gridColumnStart: i===0 ? (first.getDay()+6)%7 +1 : undefined}}
              className={cn('mx-auto grid size-9 place-items-center rounded-full text-sm tabular transition disabled:cursor-default disabled:opacity-30 sm:size-11', activity[d] ? 'bg-accent text-accent-fg':'hover:bg-surface-2',selected===d && 'ring-2 ring-fg ring-offset-2 ring-offset-bg')}
              onClick={()=>setDetail(d)} aria-label={deDate(d)+' · '+timeLabel(activity[d] || 0)}>{i+1}</button>)}
          </div>
          <p aria-live="polite" className="mt-6 border-t border-line pt-4 text-sm text-fg-2">{deDate(selected)} · {timeLabel(activity[selected] || 0)}</p>
          <p className="mt-2 text-xs text-muted">Nur auf diesem Gerät gespeichert.</p>
        </section>
        <section>
          <h2 className="mb-4 font-serif text-3xl">Zuletzt gelernt</h2>
          {list.length ? list.map(p=><a key={p.slug} href={lessonHref(p.slug)} className="flex items-center gap-3 border-t border-line py-4 hover:text-accent">
            <span className="min-w-0 flex-1"><span className="dd-kicker">{p.slug.startsWith('local-') ? 'Studio' : p.date}</span>
            <span className="mt-1 block truncate">{p.title}</span></span><ProgressLine value={p} /><ArrowUpRight className="size-4" />
          </a>) : <div className="border-t border-line pt-5">
            <p className="mb-6 text-sm text-muted">Sobald du eine Lektion startest, erscheint sie hier.</p>
            <Button asChild><a href="index.html">Zur neuesten Lektion <ArrowUpRight /></a></Button>
          </div>}
          <a className="mt-6 flex items-baseline justify-between gap-2 border-t border-line pt-6" href="notebook.html">
            <span className="font-serif text-3xl">Merkliste</span><span className="inline-flex items-center gap-2 text-sm text-muted">{words.length} Wörter <ArrowUpRight className="size-4"/></span>
          </a>
        </section>
      </div>
    </main>
    <Footer />
  </>;
}
