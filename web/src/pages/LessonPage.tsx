import { ArrowLeft, BookMarked, BookOpen, Captions, CheckCheck, CircleCheck, ExternalLink, EyeOff, Languages, Maximize, Pause, Play, RotateCcw, SkipBack, SkipForward, SlidersHorizontal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { Footer, Logo, SettingsMenu, TopBar } from '@/components/shell';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Segmented } from '@/components/ui/segmented';
import { Tip } from '@/components/ui/tooltip';
import type { Lesson } from '@/lib/data';
import { usePlayer } from '@/lib/player';
import { usePrefs, useSync, type ZhMode } from '@/lib/store';
import { linkIndex, readProgress, setCompleted, trackProgress, type Progress } from '@/lib/progress';
import { clock, cn, de } from '@/lib/utils';
import { trackStuck } from '@/lib/stuck';
import { LessonProvider, useLesson } from '@/features/lesson/context';
import { Player, Timeline, Transport } from '@/features/lesson/Player';
import { Study } from '@/features/lesson/Study';
import { Transcript } from '@/features/lesson/Transcript';
import { WordCard, useWordCard } from '@/features/lesson/WordCard';

function useIsDesktop() {
  const q = '(min-width: 1024px)';
  const [d, setD] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setD(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return d;
}

function useKeyboard(slug: string) {
  const zh = usePrefs(p => p.zh);
  const set = usePrefs(p => p.set);
  useEffect(() => {
    const order: ZhMode[] = ['hidden', 'current', 'all'];
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing ||
          t.closest('input, textarea, select, button, a, [contenteditable], [role="slider"], [role="button"], [role="separator"], [role="dialog"], [role="menu"]') ||
          useWordCard.getState().target) return;
      const p = usePlayer.getState();
      if (e.key === ' ') { e.preventDefault(); p.toggle(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); p.step(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); p.step(1); }
      else if (e.key === 'r' || e.key === 'R') p.replay();
      else if (e.key === 't' || e.key === 'T') set({ zh: order[(order.indexOf(zh) + 1) % order.length] });
      else if (e.key === 'f' || e.key === 'F') p.toggleFullscreen();
      else if (e.key === '[' || e.key === ']') {
        const sync = useSync.getState();
        const d = (sync.offsets[slug] ?? 0) + (e.key === ']' ? 0.25 : -0.25);
        sync.setOffset(slug, Math.max(-10, Math.min(10, d)));
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [zh, set, slug]);
}

function ZhToggle({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const zh = usePrefs(p => p.zh);
  const set = usePrefs(p => p.set);
  return (
    <Segmented<ZhMode>
      label="Übersetzung"
      size={size}
      value={zh}
      onChange={v => set({ zh: v })}
      options={[
        { value: 'hidden', label: <EyeOff className="size-3.5" />, title: 'Aus (T)' },
        { value: 'current', label: <Languages className="size-3.5" />, title: 'Aktueller Satz (T)' },
        { value: 'all', label: <Captions className="size-3.5" />, title: 'Alle (T)' },
      ]}
    />
  );
}

function Masthead() {
  const { lesson } = useLesson();
  const href = lesson.video.page || lesson.source_url;
  const [done, setDone] = useState(() => !!readProgress()[lesson.slug]?.completed);
  useEffect(() => {
    const change = (e: Event) => setDone((e as CustomEvent<Progress>).detail.completed);
    window.addEventListener('dd-progress', change);
    return () => window.removeEventListener('dd-progress', change);
  }, []);
  const label = done ? 'Erneut üben' : 'Als gelernt markieren';
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {lesson.local ? 'Studio' : de(lesson.date, { weekday: 'long' })} · {lesson.sentences.length} Sätze
          </p>
          <h1 className="mt-1.5 break-words font-serif text-[clamp(34px,3.8vw,56px)] leading-[1.05] tracking-[-0.02em] text-fg">
            {lesson.local ? lesson.title : <>{de(lesson.date, { day: 'numeric' })}. <i className="text-fg-2">{de(lesson.date, { month: 'long' })}</i></>}
          </h1>
        </div>
        <div className="flex shrink-0 gap-1">
          <Tip label={label}>
            <Button variant={done ? 'secondary' : 'outline'} size="icon" aria-label={label} aria-pressed={done} onClick={() => setCompleted(lesson, !done)}>
              {done ? <CheckCheck className="text-accent" /> : <CircleCheck />}
            </Button>
          </Tip>
          {href && (
            <Tip label="Quelle öffnen">
              <Button asChild variant="ghost" size="icon" aria-label="Quelle öffnen"><a href={href} target="_blank" rel="noreferrer"><ExternalLink /></a></Button>
            </Tip>
          )}
        </div>
      </div>
      {lesson.note && <p className="mt-3 text-xs leading-relaxed text-muted">{lesson.note}</p>}
    </div>
  );
}

function NowPlaying() {
  const { lesson, storyOf } = useLesson();
  const active = usePlayer(s => s.active);
  const started = usePlayer(s => s.started);
  const playing = usePlayer(s => s.playing);
  const k = storyOf(active);
  const story = lesson.stories[k];
  return (
    <div className="pointer-events-none absolute left-1/2 hidden -translate-x-1/2 lg:block">
      <AnimatePresence mode="wait">
        {started && story && (
          <motion.p
            key={k}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="flex max-w-[36vw] items-center gap-2.5 text-[13px] text-fg-2"
          >
            <span className={cn('size-1.5 shrink-0 rounded-full bg-accent', playing && 'animate-pulse')} />
            <span className="font-mono text-[11px] tabular text-faint">{String(k + 1).padStart(2, '0')}/{String(lesson.stories.length).padStart(2, '0')}</span>
            <span lang="de" className="truncate font-medium">{story.title}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function ResizeHandle() {
  return (
    <PanelResizeHandle className="group relative w-px bg-line outline-none transition-colors data-[resize-handle-state=drag]:bg-accent data-[resize-handle-state=hover]:bg-line-2">
      <span className="absolute left-1/2 top-1/2 h-10 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-line-2 opacity-0 transition-opacity group-hover:opacity-100 group-data-[resize-handle-state=drag]:bg-accent group-data-[resize-handle-state=drag]:opacity-100" />
    </PanelResizeHandle>
  );
}

function Desktop() {
  const right = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState('story');
  return (
    <PanelGroup direction="horizontal" autoSaveId="dd-lesson-split" className="!h-[calc(100dvh-56px)]">
      <Panel defaultSize={42} minSize={36} maxSize={58} className="flex">
        <div className="flex min-h-0 w-full flex-col gap-5 overflow-y-auto px-5 pb-8 pt-5 scrollbar-thin xl:px-8">
          <Masthead />
          <Player />
          <Transport />
          <Study tab={tab} onTab={setTab} className="min-h-[360px] flex-1" />
        </div>
      </Panel>
      <ResizeHandle />
      <Panel minSize={36} className="flex">
        <div ref={right} className="relative min-h-0 w-full overflow-y-auto scrollbar-thin">
          <div className="mx-auto max-w-[780px] px-8 pb-[45vh] pt-2 xl:px-12">
            <Transcript scroller={right} />
          </div>
        </div>
      </Panel>
    </PanelGroup>
  );
}

function Mobile() {
  const { lesson } = useLesson();
  const media = useRef<HTMLDivElement>(null);
  const doc = useRef<HTMLElement | null>(document.scrollingElement as HTMLElement);
  const [drawer, setDrawer] = useState<string | null>(null);
  const p = usePlayer();
  const controls = !!p.el && !p.failed;
  useLayoutEffect(() => {
    const el = media.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const height = getComputedStyle(el).position === 'sticky' ? el.offsetHeight : 0;
      document.documentElement.style.setProperty('--media-h', height + 'px');
    });
    ro.observe(el);
    const untrack = trackStuck(window, '[data-media]');
    return () => { ro.disconnect(); untrack(); document.documentElement.style.removeProperty('--media-h'); };
  }, []);
  return (
    <>
      <div className="px-4 pb-3 pt-4"><Masthead /></div>
      <div ref={media} data-media className={cn('px-3 pb-2 pt-1',
        (controls || lesson.video.youtube) && 'dd-stick sticky top-14 z-20 [@media(max-height:460px)]:static')}>
        <Player />
      </div>
      <div className="px-4 pb-44 [--sticky-top:calc(56px+var(--media-h,0px))] [&_header.sticky]:top-[var(--sticky-top)]">
        <Transcript scroller={doc} />
      </div>
      <div data-dock className="fixed inset-x-0 bottom-0 z-30 border-t border-line px-3 pb-[calc(8px+env(safe-area-inset-bottom))] dd-frost">
        {controls && (
          <div className="mx-auto flex max-w-xl items-center gap-2 pt-1 font-mono text-[10px] tabular text-muted">
            {clock(p.time)}<div className="min-w-0 flex-1"><Timeline /></div>{clock(p.duration || lesson.duration)}
          </div>
        )}
        <div className={cn('mx-auto flex max-w-xl items-center justify-between gap-0.5', !controls && 'pt-2')}>
          {controls ? <>
            <Button variant="ghost" size="icon" aria-label="Zurück" onClick={() => p.step(-1)}><SkipBack /></Button>
            <Button variant="accent" size="icon-lg" aria-label={p.playing ? 'Pause' : 'Abspielen'} onClick={p.toggle}>
              {p.playing ? <Pause className="size-5 fill-current" /> : <Play className="ml-0.5 size-5 fill-current" />}
            </Button>
            <Button variant="ghost" size="icon" aria-label="Weiter" onClick={() => p.step(1)}><SkipForward /></Button>
            <Button variant="ghost" size="icon" aria-label="Wiederholen" onClick={p.replay}><RotateCcw /></Button>
            <Button variant="ghost" size="icon" aria-label="Wiedergabe" onClick={() => setDrawer('controls')}><SlidersHorizontal /></Button>
            {!lesson.video.audio && <Button variant="ghost" size="icon" aria-label="Vollbild" onClick={p.toggleFullscreen}><Maximize /></Button>}
          </> : <span className="ml-2 text-sm text-muted">{lesson.video.youtube ? 'YouTube' : 'Lesemodus'}</span>}
          <Button variant="secondary" size={controls ? 'icon' : 'sm'} aria-label="Wörter" onClick={() => setDrawer('story')}><BookOpen />{!controls && 'Lektion'}</Button>
        </div>
      </div>
      <Drawer open={!!drawer} onOpenChange={o => { if (!o) setDrawer(null); }} title={drawer === 'controls' ? 'Wiedergabe' : 'Lektion'}>
        {drawer === 'controls'
          ? <><h2 className="mb-4 font-serif text-3xl">Wiedergabe</h2><Transport compact /></>
          : <Study tab={drawer ?? 'story'} onTab={setDrawer} />}
      </Drawer>
    </>
  );
}

function Body() {
  const { lesson } = useLesson();
  const desktop = useIsDesktop();
  const offset = useSync(s => s.offsets[lesson.slug] ?? 0);
  const close = useWordCard(s => s.close);
  useKeyboard(lesson.slug);
  useLayoutEffect(() => {
    const previous = readProgress()[lesson.slug];
    const linked = linkIndex(lesson);
    const shift = useSync.getState().offsets[lesson.slug] ?? 0;
    const index = linked ?? (previous && !previous.completed && lesson.sentences[previous.index] ? previous.index : undefined);
    const start = index == null ? null : lesson.sentences[index]?.start;
    const time = linked != null && start != null ? Math.max(0, start + shift) : index == null ? 0 : previous?.time ?? 0;
    usePlayer.getState().prepare(lesson.sentences, shift, time, index);
    document.title = (lesson.title || de(lesson.date, { day: 'numeric', month: 'long' })) + ' — Deutsch Daily';
    const onHash = () => {
      const index = linkIndex(lesson);
      if (index != null) usePlayer.getState().select(index, false);
    };
    window.addEventListener('hashchange', onHash);
    const stop = trackProgress(lesson);
    return () => { stop(); window.removeEventListener('hashchange', onHash); };
  }, [lesson]);
  useEffect(() => { if (offset !== usePlayer.getState().shift) usePlayer.getState().setShift(offset); }, [offset]);
  useEffect(() => close, [close]);
  const back = lesson.local ? 'studio.html' : 'archive.html';
  const returnToSource = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !document.referrer) return;
    const referrer = new URL(document.referrer);
    if (referrer.origin === location.origin && referrer.pathname === new URL(back, location.href).pathname && history.length > 1) {
      e.preventDefault();
      history.back();
    }
  };
  return (
    <div className={cn(desktop && 'h-dvh overflow-hidden')}>
      <TopBar>
        <Button variant="ghost" size="icon" asChild aria-label={lesson.local ? 'Studio' : 'Archiv'}><a href={back} onClick={returnToSource}><ArrowLeft /></a></Button>
        <Logo className="max-sm:hidden" />
        <NowPlaying />
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {lesson.sentences.some(s => s.zh) && <ZhToggle size={desktop ? 'md' : 'sm'} />}
          <Tip label="Merkliste"><Button variant="ghost" size="icon" asChild aria-label="Merkliste"><a href="notebook.html"><BookMarked /></a></Button></Tip>
          <SettingsMenu />
        </div>
      </TopBar>
      {desktop ? <Desktop /> : <Mobile />}
      {!desktop && <div className="pb-24"><Footer /></div>}
      <WordCard />
    </div>
  );
}

export function LessonPage({ lesson }: { lesson: Lesson }) {
  return (
    <LessonProvider lesson={lesson}>
      <Body />
    </LessonProvider>
  );
}
