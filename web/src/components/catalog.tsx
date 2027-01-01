import { ArrowUpRight, Bookmark, Check, BookOpen, Play } from 'lucide-react';
import type { CatalogItem } from '@/lib/data';
import type { Catalog } from '@/lib/catalog';
import { percent } from '@/lib/catalog';
import { lessonHref, type Progress } from '@/lib/progress';
import { cn, de, minutes } from '@/lib/utils';
import { Button } from './ui/button';

export function Favorite({ catalog, item }: {catalog: Catalog; item: CatalogItem}) {
  const saved = catalog.bookmarks.includes(item.slug);
  return (
    <Button size="icon" variant="ghost" aria-pressed={saved} className={saved ? 'text-accent' : 'text-muted'}
      onClick={() => catalog.toggle(item.slug)} aria-label={'Favorit · ' + item.date} title={saved ? 'Aus Favoriten entfernen' : 'Als Favorit speichern'}>
      <Bookmark className={cn('size-[18px]', saved && 'fill-current')} />
    </Button>
  );
}

export function ProgressLine({ value }: {value: Progress}) {
  const pct = percent(value);
  return (
    <span className="inline-flex items-center gap-2 font-mono text-xs tabular text-muted">
      {value.completed ? <Check className="size-4 text-accent" aria-label="Abgeschlossen" /> :
        <span className="h-[3px] w-16 overflow-hidden rounded-full bg-line-2"><span className="block h-full bg-accent" style={{width:pct+'%'}} /></span>}
      {pct}%
    </span>
  );
}

export function Continue({ value }: {value: Progress}) {
  return (
    <a className="group flex items-center gap-4 border-y border-line py-5 sm:gap-6" href={lessonHref(value.slug)}>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-accent-fg transition-transform group-hover:scale-105"><Play className="ml-0.5 size-4 fill-current" /></span>
      <span className="min-w-0 flex-1">
        <span className="dd-kicker">Weiterlernen · Satz {value.index + 1} von {value.total}</span>
        <span className="mt-1 block truncate text-base sm:text-lg">{value.title}</span>
      </span>
      <ProgressLine value={value} />
      <ArrowUpRight className="hidden size-5 sm:block" />
    </a>
  );
}

export function Episode({item, catalog, match, showMonth=false}:{
  item: CatalogItem; catalog: Catalog; match?: number; showMonth?: boolean;
}) {
  const p = catalog.progress[item.slug];
  const failed = catalog.status[item.slug] === 'failed' || !item.mp4;
  const found = match !== undefined && match >= 0;
  return (
    <li className="group flex items-center gap-1 border-b border-line py-1 last:border-none sm:gap-4">
      <a href={lessonHref(item.slug, found ? item.indices?.[match] : undefined)}
        className="flex min-w-0 flex-1 items-center gap-4 py-3 sm:gap-7">
        <span className="flex w-[60px] shrink-0 items-baseline gap-1.5 sm:w-[78px]">
          <span className="font-serif text-[32px] leading-none tabular">{item.date.slice(8)}</span>
          <span className="font-mono text-[11px] text-muted">{de(item.date,showMonth ? {month:'short'} : {weekday:'short'})}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] leading-snug text-fg-2 transition group-hover:text-fg sm:line-clamp-1 sm:text-base">
            {found ? item.titles[match] : item.titles.slice(0,3).join(' · ')}
          </span>
          {found && item.titles_zh[match] && <span lang="zh-CN" className="mt-1 block text-sm text-muted">{item.titles_zh[match]}</span>}
          <span className="mt-1 flex items-center gap-2 text-xs text-muted md:hidden">
            {failed ? 'Lesemodus' : !!item.duration && minutes(item.duration)}
            {p && <ProgressLine value={p} />}
          </span>
        </span>
        <span className="hidden shrink-0 items-center gap-5 md:flex">
          {p && <ProgressLine value={p} />}
          {failed ? <BookOpen className="size-4 text-muted" aria-label="Lesemodus" /> :
            <span className="font-mono text-xs tabular text-muted">{item.duration ? minutes(item.duration) : ''}</span>}
          <ArrowUpRight className="size-4 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </a>
      <Favorite catalog={catalog} item={item} />
    </li>
  );
}
