import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Episode } from '@/components/catalog';
import { Footer, SiteHeader } from '@/components/shell';
import { Button } from '@/components/ui/button';
import { useCatalog } from '@/lib/catalog';
import type { CatalogItem } from '@/lib/data';
import { de, deDate } from '@/lib/utils';

const filters = ['Alle', 'Neu', 'In Arbeit', 'Abgeschlossen', 'Favoriten'] as const;
const norm = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');

export function ArchivePage({items}: {items: CatalogItem[]}) {
  const catalog = useCatalog();
  const search = useRef<HTMLInputElement>(null);
  const months = [...new Set(items.map(item => item.date.slice(0,7)))];
  const initial = new URLSearchParams(location.search);
  const [query, setQuery] = useState(initial.get('q') ?? '');
  const [month, setMonth] = useState(months.find(m => m === initial.get('month')) ?? '');
  const [filter, setFilter] = useState<typeof filters[number]>(filters.find(f => f === initial.get('filter')) ?? 'Alle');
  const [media, setMedia] = useState(['available', 'failed', 'unknown'].find(v => v === initial.get('media')) ?? '');

  useEffect(() => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (month) params.set('month', month);
    if (filter !== 'Alle') params.set('filter', filter);
    if (media) params.set('media', media);
    history.replaceState(history.state, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
  }, [query, month, filter, media]);

  useEffect(() => {
    const focusSearch = () => {
      if (location.hash === '#search') {
        search.current?.focus();
        history.replaceState(history.state, '', location.pathname + location.search);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target === search.current || (e.target as Element).closest('input,textarea,select,[role=dialog]')) return;
      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    focusSearch();
    window.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', focusSearch);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('hashchange', focusSearch);
    };
  }, []);

  const terms = norm(query).trim().split(/\s+/).filter(Boolean);
  const groups = new Map<string, {item: CatalogItem; match: number}[]>();
  let total = 0;
  for (const item of items) {
    const ym = item.date.slice(0,7);
    if (month && ym !== month) continue;
    const p = catalog.progress[item.slug];
    if (filter === 'Neu' && p || filter === 'In Arbeit' && (!p || p.completed) ||
      filter === 'Abgeschlossen' && !p?.completed || filter === 'Favoriten' && !catalog.bookmarks.includes(item.slug)) continue;
    const status = !item.mp4 ? 'failed' : catalog.status[item.slug] ?? 'unknown';
    if (media && media !== status) continue;
    const date = norm(item.date + ' ' + deDate(item.date));
    const remaining = terms.filter(t => !date.includes(t));
    const titles = item.titles.map((title,i) => norm(title + ' ' + (item.titles_zh[i] ?? '')));
    if (!remaining.every(t => titles.some(title => title.includes(t)))) continue;
    const match = remaining.length ? titles.findIndex(title => remaining.every(t => title.includes(t))) : -1;
    if (!groups.has(ym)) groups.set(ym, []);
    groups.get(ym)!.push({item, match});
    total++;
  }
  const dirty = query || month || filter !== 'Alle' || media;

  return <>
    <SiteHeader active="archive" />
    <main id="archive" className="dd-container pb-24 pt-12 sm:pt-20">
      <div className="flex flex-wrap items-end justify-between gap-6 pb-7">
        <h1 className="dd-page-heading">Archiv <sup className="align-super font-mono text-sm tracking-normal text-muted">{total}</sup></h1>
        <label className="flex w-full items-center gap-3 border-b border-line-2 py-2.5 focus-within:border-accent md:w-96">
          <Search className="size-5 shrink-0 text-muted" />
          <input ref={search} value={query} onChange={e => setQuery(e.target.value)} type="search" aria-label="Suchen" placeholder="Thema oder Datum suchen" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted" />
          <kbd className="hidden rounded border border-line-2 px-1.5 text-xs text-muted md:block">/</kbd>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
        <div className="flex max-w-full flex-wrap items-center gap-1 max-sm:[&_button]:px-2 max-sm:[&_button]:text-xs">
          {filters.map(f => <Button key={f} size="sm" variant={f===filter ? 'default':'ghost'} aria-pressed={f===filter} onClick={() => setFilter(f)}>{f}</Button>)}
        </div>
        <div className="flex max-w-full items-center gap-2">
          <select aria-label="Monat" className="dd-input rounded-full py-2 text-[13px]" value={month} onChange={e => setMonth(e.target.value)}>
            <option value="">Alle Monate</option>
            {months.map(m => <option key={m} value={m}>{de(m+'-15',{month:'long',year:'numeric'})}</option>)}
          </select>
          <select aria-label="Videostatus auf diesem Gerät" title="Letzter Abruf auf diesem Gerät" className="dd-input rounded-full py-2 text-[13px]" value={media} onChange={e => setMedia(e.target.value)}>
            <option value="">Alle Videos</option>
            <option value="available">Zuletzt verfügbar</option>
            <option value="failed">Ladefehler</option>
            <option value="unknown">Ungeprüft</option>
          </select>
          {dirty && <Button variant="ghost" size="icon-sm" aria-label="Filter zurücksetzen" onClick={() => {setQuery(''); setMonth(''); setFilter('Alle'); setMedia('');}}><X /></Button>}
        </div>
      </div>
      {[...groups].map(([m,list]) =>
        <section key={m} className="grid gap-x-8 border-b border-line py-6 lg:grid-cols-[200px_1fr]">
          <h2 className="mb-1 font-serif text-[28px] italic text-fg-2 lg:sticky lg:top-20 lg:self-start lg:pt-2">{de(m+'-15',{month:'long',year:'numeric'})}</h2>
          <ul className="min-w-0">{list.map(({item,match}) => <Episode key={item.slug} catalog={catalog} item={item} match={match} />)}</ul>
        </section>)}
      {!total && <div className="grid justify-items-center gap-4 py-16 text-center">
        <p className="font-serif text-3xl text-fg-2">Keine passenden Sendungen</p>
        <Button asChild variant="outline"><a href="archive.html">Alle Sendungen</a></Button>
      </div>}
    </main>
    <Footer />
  </>;
}
