import { ArrowDown, Bookmark, Languages, Link2, MoreHorizontal } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { toast } from 'sonner';
import { lessonHref } from '@/lib/progress';
import { AnimatePresence, motion } from 'motion/react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Sentence } from '@/lib/data';
import { usePlayer } from '@/lib/player';
import { useNotebook, usePrefs, useSentences } from '@/lib/store';
import { clock, cn } from '@/lib/utils';
import { trackStuck } from '@/lib/stuck';
import { useLesson } from './context';
import { useWordCard } from './WordCard';

function Equalizer() {
  const playing = usePlayer(s => s.playing);
  return (
    <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
      {[0, 1, 2, 3].map(k => (
        <motion.span
          key={k}
          className="w-[3px] rounded-full bg-accent"
          animate={playing ? { height: ['30%', '100%', '45%', '80%', '30%'] } : { height: '35%' }}
          transition={playing ? { duration: 0.9 + k * 0.17, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.3 }}
        />
      ))}
    </span>
  );
}

function SentenceActions({ i, saved }: { i: number; saved: boolean }) {
  const { lesson, storyOf } = useLesson();
  const sentence = lesson.sentences[i];
  const toggle = useSentences(s => s.toggle);
  const [open, setOpen] = useState(false);
  const save = () => {
    const { slug, date } = lesson;
    if (toggle({ slug, date, index: i, topic: lesson.stories[storyOf(i)]?.title, de: sentence.de, zh: sentence.zh }) && !saved) {
      toast.success('Satz gemerkt');
    }
    setOpen(false);
  };
  const share = async () => {
    const url = new URL(lessonHref(lesson.slug, i), location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link kopiert');
    } catch { window.prompt('Link kopieren', url); }
    setOpen(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" aria-label={'Satz ' + (i + 1) + ' · Optionen'} data-action={i} className={cn(
          'inline-grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg focus-visible:opacity-100',
          !saved && !open && 'opacity-60 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100',
        )}>
          {saved ? <Bookmark className="size-4 fill-current text-accent" /> : <MoreHorizontal className="size-4" />}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="bottom" align="end" sideOffset={4} collisionPadding={14} className="z-50 grid gap-1 rounded-2xl border bg-surface p-1.5 shadow-[var(--shadow)]">
          <Button size="sm" variant="ghost" className="justify-start" onClick={save}><Bookmark />{saved ? 'Satz entfernen' : 'Satz merken'}</Button>
          {!lesson.local && <Button size="sm" variant="ghost" className="justify-start" onClick={share}><Link2 />Link zum Satz</Button>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/* Lyrics-style transcript: official sentences, timed, one Chinese line under each. */

const Line = memo(function Line({
  s, i, state, revealed, timed, saved, bookmarked,
}: {
  s: Sentence; i: number; state: 'active' | 'past' | 'future' | 'static'; revealed: boolean; timed: boolean; saved: Set<string>; bookmarked: boolean;
}) {
  const { tokenize, lesson } = useLesson();
  const zhMode = usePrefs(p => p.zh);
  const automatic = zhMode === 'current' && state === 'active';
  const showZh = !!s.zh && (zhMode === 'all' || revealed || automatic);
  let first = true;
  const dim = state === 'past' || state === 'future';
  return (
    <motion.div
      data-i={i}
      layout="position"
      className={cn(
        'group relative grid grid-cols-[2.9rem_minmax(0,1fr)_2rem] gap-x-1.5 rounded-2xl py-2.5 transition-opacity duration-300 ease-out sm:gap-x-3',
        timed && 'cursor-pointer',
        dim && 'opacity-[var(--lyric-dim)] hover:opacity-90 focus-within:opacity-100',
      )}
    >
      <div className="pt-1">
        {timed ? (
          <button
            type="button"
            data-seek={i}
            aria-label={clock(s.start)}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-full px-1.5 font-mono text-[11px] tabular text-faint transition',
              'hover:bg-surface-2 hover:text-fg',
              state === 'active' && 'text-accent hover:text-accent',
            )}
          >
            {state === 'active' ? <Equalizer /> : clock(s.start)}
          </button>
        ) : (
          <button type="button" data-select={i} aria-label={'Satz ' + (i + 1)} className={cn(
            'inline-flex h-6 items-center rounded-full px-2 font-mono text-[11px] tabular text-muted hover:bg-surface-2',
            state === 'active' && 'text-accent',
          )}>{String(i + 1).padStart(2, '0')}</button>
        )}
      </div>
      <div className="min-w-0">
        <p
          lang="de"
          className={cn(
            'origin-left [overflow-wrap:anywhere] text-pretty font-semibold tracking-[-0.012em] text-fg transition-[transform] duration-500 ease-[var(--ease-out-expo)]',
            'text-[calc(clamp(19px,1.55vw,25px)*var(--reader-scale))] leading-[1.42]',
            state === 'active' && 'scale-[1.015]',
          )}
        >
          {tokenize(s.de, i).map((t, k) => {
            const focusable = first && !!t.key;
            if (t.key) first = false;
            return t.key ? (
              <span
                key={k}
                className="dd-word"
                data-key={t.key}
                data-ed={lesson.gloss[t.key]?.source === 'editorial' ? '1' : undefined}
                data-saved={saved.has(t.key) ? '1' : undefined}
                role="button"
                tabIndex={focusable ? 0 : -1}
              >
                {t.text}
              </span>
            ) : (
              <span key={k}>{t.text}</span>
            );
          })}
          {s.zh && zhMode !== 'all' && !automatic && (
            <button
              type="button"
              data-reveal={i}
              aria-label={revealed ? 'Übersetzung ausblenden' : 'Übersetzung'}
              aria-pressed={revealed}
              className="ml-2 inline-flex size-6 translate-y-[-2px] items-center justify-center rounded-full align-middle text-faint opacity-0 transition hover:bg-surface-2 hover:text-fg group-hover:opacity-100 focus-visible:opacity-100 max-lg:opacity-60 aria-pressed:opacity-100 aria-pressed:text-accent"
            >
              <Languages className="size-3.5" />
            </button>
          )}
        </p>
        <AnimatePresence initial={false}>
          {showZh && (
            <motion.p
              initial={{ opacity: 0, height: 0, y: -4 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -4 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <span className="block pt-1.5 text-[calc(15.5px*var(--reader-scale))] leading-relaxed text-muted">{s.zh}</span>
            </motion.p>
          )}
        </AnimatePresence>
      </div>
      <SentenceActions i={i} saved={bookmarked} />
    </motion.div>
  );
});

export function Transcript({ scroller }: { scroller: React.RefObject<HTMLElement | null> }) {
  const { lesson } = useLesson();
  const active = usePlayer(s => s.active);
  const started = usePlayer(s => s.started);
  const hasVideo = usePlayer(s => !!s.el && !s.failed);
  const playFrom = usePlayer(s => s.playFrom);
  const follow = usePrefs(p => p.follow);
  const zhMode = usePrefs(p => p.zh);
  const words = useNotebook(s => s.words);
  const openWord = useWordCard(s => s.open);
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set());
  const [detached, setDetached] = useState(false);
  const saved = useMemo(() => new Set(words.map(w => w.key)), [words]);
  const bookmarks = useSentences(s => s.sentences);
  const marked = useMemo(() => new Set(bookmarks.filter(s => s.slug === lesson.slug).map(s => s.index)), [bookmarks, lesson.slug]);
  const timed = hasVideo || !!lesson.video.youtube;

  useEffect(() => setRevealed(new Set()), [zhMode]);
  const onReveal = useCallback((i: number) => setRevealed(r => {
    const next = new Set(r);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    return next;
  }), []);

  /* Keep the active line in the middle of what is actually visible, Apple-Music style. */
  const center = useCallback((smooth = true) => {
    const box = scroller.current;
    const el = box?.querySelector<HTMLElement>(`[data-i="${usePlayer.getState().active}"]`);
    if (!box || !el) return;
    const isWindow = box === document.scrollingElement;
    let top: number, bottom: number;
    if (isWindow) {
      // Phone: below the top bar + sticky video, above the bottom transport bar.
      const media = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--media-h')) || 0;
      const header = el.closest('section')?.querySelector('header');
      top = 56 + media + (header?.offsetHeight ?? 0);
      bottom = document.querySelector('[data-dock]')?.getBoundingClientRect().top ?? window.innerHeight;
    } else {
      const r = box.getBoundingClientRect();
      top = r.top + 72; // room for the pinned story header
      bottom = r.bottom;
    }
    const r = el.getBoundingClientRect();
    const offset = r.top - top - Math.max(0, (bottom - top - r.height) / 2);
    if (Math.abs(offset) < 4) return;
    (isWindow ? window : box).scrollBy({ top: offset, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  }, [scroller]);

  /* Follow the playhead; re-centre once more after the translation line has animated in. */
  useEffect(() => {
    if (active < 0 || !follow || detached || !started) return;
    center();
    const t = setTimeout(() => center(), 340);
    return () => clearTimeout(t);
  }, [active, follow, detached, started, center]);

  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    return trackStuck(box === document.scrollingElement ? window : box, 'header.dd-stick', box);
  }, [scroller]);

  /* Only real user input pauses following (scroll events also come from layout shifts and our own
     smooth scrolling). Following resumes by itself after a short pause, or at once via the button. */
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const target: HTMLElement | Window = box === document.scrollingElement ? window : box;
    let resume = 0;
    const pause = () => {
      if (!usePlayer.getState().started) return;
      setDetached(true);
      clearTimeout(resume);
      resume = window.setTimeout(() => { if (usePlayer.getState().playing && !useWordCard.getState().target) setDetached(false); }, 4000);
    };
    const onKey = (e: KeyboardEvent) => {
      if (['PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) pause();
    };
    const onPointer = (e: PointerEvent) => {
      // grabbing the scrollbar of the transcript panel
      if (target !== window && e.offsetX > (box as HTMLElement).clientWidth) pause();
    };
    target.addEventListener('wheel', pause, { passive: true });
    target.addEventListener('touchmove', pause, { passive: true });
    target.addEventListener('pointerdown', onPointer as EventListener);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(resume);
      target.removeEventListener('wheel', pause);
      target.removeEventListener('touchmove', pause);
      target.removeEventListener('pointerdown', onPointer as EventListener);
      window.removeEventListener('keydown', onKey);
    };
  }, [scroller]);

  function onClick(e: React.MouseEvent) {
    const el = e.target as HTMLElement;
    const word = el.closest<HTMLElement>('.dd-word');
    if (word) {
      const line = word.closest<HTMLElement>('[data-i]');
      const i = Number(line?.dataset.i ?? -1);
      const story = lesson.stories[lesson.stories.findIndex(s => i >= s.from && i <= s.to)];
      usePlayer.getState().cancelWait();
      openWord({ index: i, sentenceZh: lesson.sentences[i]?.zh, el: word, key: word.dataset.key!, surface: word.textContent || '', sentence: lesson.sentences[i]?.de || '', topic: story?.title || '' });
      return;
    }
    const seek = el.closest<HTMLElement>('[data-seek]');
    if (seek) { setDetached(false); playFrom(Number(seek.dataset.seek)); return; }
    const reveal = el.closest<HTMLElement>('[data-reveal]');
    if (reveal) { onReveal(Number(reveal.dataset.reveal)); return; }
    if (el.closest('[data-select]') || (!el.closest('button, a, [role=dialog]') && !window.getSelection()?.toString())) {
      const row = el.closest<HTMLElement>('[data-i]');
      if (!row) return;
      setDetached(false);
      usePlayer.getState().select(Number(row.dataset.i), timed);
    }
  }
  function onKey(e: React.KeyboardEvent) {
    const word = (e.target as HTMLElement).closest('.dd-word');
    if (word && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      const tokens = Array.from(word.closest('p')!.querySelectorAll<HTMLElement>('.dd-word'));
      const next = tokens[tokens.indexOf(word as HTMLElement) + (e.key === 'ArrowLeft' ? -1 : 1)];
      if (next) {
        (word as HTMLElement).tabIndex = -1;
        next.tabIndex = 0;
        next.focus();
      }
    }
    if (word && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); onClick(e as unknown as React.MouseEvent); }
  }

  const stateOf = (i: number): 'active' | 'past' | 'future' | 'static' => {
    if (!started || active < 0) return 'static';
    if (i === active) return 'active';
    return !timed ? 'static' : i < active ? 'past' : 'future';
  };

  return (
    <div onClick={onClick} onKeyDown={onKey} className="relative">
      {lesson.stories.map((story, k) => (
        <section key={k} id={`story-${k + 1}`} aria-labelledby={`story-h-${k}`} className="scroll-mt-28 pb-6">
          <header className="dd-stick sticky top-0 z-10 -mx-3 mb-1 rounded-b-2xl px-3 pb-3 pt-4 lg:pt-6">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-[11px] tabular text-accent">{String(k + 1).padStart(2, '0')}</span>
              <h2 id={`story-h-${k}`} lang="de" className="break-words font-serif text-[25px] lg:text-[28px] leading-tight tracking-[-0.01em] text-fg">{story.title}</h2>
            </div>
            {story.title_zh && zhMode !== 'hidden' && <p className="mt-0.5 pl-[calc(11px*2+12px)] text-[13px] text-muted">{story.title_zh}</p>}
          </header>
          {lesson.sentences.slice(story.from, story.to + 1).map((s, j) => {
            const i = story.from + j;
            return <Line key={i} s={s} i={i} state={stateOf(i)} revealed={revealed.has(i)} timed={timed && s.start != null} saved={saved} bookmarked={marked.has(i)} />;
          })}
        </section>
      ))}

      <AnimatePresence>
        {detached && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="pointer-events-none sticky bottom-6 z-20 flex justify-center max-lg:bottom-24"
          >
            <Button variant="secondary" size="icon" aria-label="Aktueller Satz" className="pointer-events-auto shadow-[var(--shadow)] backdrop-blur" onClick={() => { setDetached(false); center(); }}>
              <ArrowDown />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
