import { ArrowRight, Play } from 'lucide-react';
import { motion, useScroll, useTransform } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Footer, SiteHeader } from '@/components/shell';
import type { CatalogItem } from '@/lib/data';
import { cn, de, minutes } from '@/lib/utils';

import { Continue, Episode, Favorite } from '@/components/catalog';
import { recentLessons, useCatalog, type Catalog } from '@/lib/catalog';
import { lessonHref } from '@/lib/progress';

const ease = [0.16, 1, 0.3, 1] as const;

function HeroVideo({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v || matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(max-width: 767px)').matches) return;
    v.preload = 'metadata';
    v.src = src;
    const start = () => { v.currentTime = 48; v.play().then(() => setOn(true)).catch(() => {}); };
    const loop = () => { if (v.currentTime > 72) v.currentTime = 48; };
    v.addEventListener('loadedmetadata', start, { once: true });
    v.addEventListener('timeupdate', loop);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) v.pause();
      else if (v.readyState >= 2) v.play().catch(() => {});
    });
    observer.observe(v);
    return () => {
      observer.disconnect();
      v.removeEventListener('loadedmetadata', start);
      v.removeEventListener('timeupdate', loop);
      v.pause();
    };
  }, [src]);
  return (
    <video
      ref={ref}
      muted
      playsInline
      preload="none"
      aria-hidden
      className={cn('absolute inset-0 h-full w-full object-cover transition-opacity duration-[2400ms] [mask-image:radial-gradient(85%_75%_at_72%_38%,black_20%,transparent_78%)]', on ? 'opacity-30' : 'opacity-0')}
    />
  );
}

function Latest({ it, catalog }: { it: CatalogItem; catalog: Catalog }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const fade = useTransform(scrollYProgress, [0, 0.85], [1, 0]);
  return (
    <section ref={ref} className="relative isolate -mt-14 overflow-hidden pt-14">
      {it.mp4 && <HeroVideo src={it.mp4} />}
      <motion.div
        style={{ y, opacity: fade }}
        className="dd-container relative grid min-h-[min(74svh,820px)] content-end gap-10 pb-14 pt-24 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,1fr)] lg:items-end lg:pb-20"
      >
        <div>
          <motion.p
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2, delay: 0.2 }}
            className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted"
          >
            {de(it.date, { weekday: 'long' })} · {it.date.slice(0, 4)}
          </motion.p>
          <h1 className="mt-4 font-serif text-[clamp(82px,14vw,218px)] leading-[0.82] tracking-[-0.035em] text-fg">
            <a href={lessonHref(it.slug)}>
            <motion.span className="block" initial={{ opacity: 0, y: 48 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.2, ease }}>
              {de(it.date, { day: 'numeric' })}.
            </motion.span>
            <motion.span className="block italic text-fg-2" initial={{ opacity: 0, y: 48 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.2, ease, delay: 0.08 }}>
              {de(it.date, { month: 'long' })}
            </motion.span>
            </a>
          </h1>
        </div>

        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.1, ease, delay: 0.25 }}>
          <ol className="divide-y divide-[var(--line)] border-y border-line">
            {it.titles.slice(0, 5).map((t, i) => (
              <li key={i} lang="de">
                <a className="group grid grid-cols-[2rem_1fr] items-baseline py-3 text-base leading-snug text-fg-2 transition-colors hover:text-fg sm:py-3.5 sm:text-[17px]" href={lessonHref(it.slug, it.indices?.[i])}>
                <span className="pt-0.5 font-mono text-[11px] tabular text-muted group-hover:text-accent">{String(i + 1).padStart(2, '0')}</span>
                {t}
                </a>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex items-center gap-4">
            <a href={lessonHref(it.slug)} aria-label="Lektion öffnen" className="grid size-14 place-items-center rounded-full bg-accent text-accent-fg shadow-[0_10px_40px_-8px_var(--accent)] transition-transform duration-500 ease-[var(--ease-out-expo)] hover:scale-110">
              <Play className="ml-0.5 size-5 fill-current" />
            </a>
            {it.duration && <span className="font-mono text-sm tabular text-muted">{minutes(it.duration)}</span>}
            <Favorite catalog={catalog} item={it} />
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}

export function HomePage({ items }: { items: CatalogItem[] }) {
  const catalog = useCatalog();
  const current = recentLessons(items, catalog.progress).find(entry => !entry.completed);
  useEffect(() => {
    document.title = 'Deutsch Daily';
    if (location.hash === '#archive') location.replace('archive.html');
  }, []);
  return (
    <>
      <SiteHeader active="home" />
      <main>
        {items[0] && <Latest it={items[0]} catalog={catalog} />}
        <section className="dd-container pb-24">
          {current && <Continue value={current} />}
          <div className="flex items-end justify-between gap-3 border-b border-line pb-5 pt-9">
            <h2 className="font-serif text-[clamp(38px,5vw,64px)] leading-none tracking-[-0.02em]">Zuletzt erschienen</h2>
            <a className="flex items-center gap-2 pb-1 text-sm text-fg-2 hover:text-fg" href="archive.html">Archiv <ArrowRight className="size-4" /></a>
          </div>
          <ul>{items.slice(1, 8).map(item => <Episode key={item.slug} item={item} catalog={catalog} showMonth />)}</ul>
          {!items.length && <p className="py-10 text-muted">Noch keine Sendungen. <a className="underline" href="studio.html">Eigene Lektion erstellen</a></p>}
        </section>
      </main>
      <Footer />
    </>
  );
}
