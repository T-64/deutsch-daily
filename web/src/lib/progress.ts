import { toast } from 'sonner';
import type { Lesson } from './data';
import { recent, useNotebook, useSentences } from './store';
import { usePlayer } from './player';

export interface Progress {
  slug: string;
  date: string;
  title: string;
  time: number;
  duration: number;
  index: number;
  total: number;
  updatedAt: number;
  completed: boolean;
  seconds: number;
  visited: number[];
}

type Status = 'available' | 'failed';
const PROGRESS = 'dd-progress-v1';
const ACTIVITY = 'dd-activity-v1';
const STATUS = 'dd-media-v1';

function readMap<T>(name: string): Record<string, T> {
  try {
    const value = JSON.parse(localStorage.getItem(name) ?? 'null');
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch { /* no persistent storage available */ }
  return {};
}
let warned = false;
function writeMap(name: string, value: unknown) {
  try {
    localStorage.setItem(name, JSON.stringify(value));
  } catch {
    if (!warned) toast.error('Lernfortschritt konnte nicht gespeichert werden.');
    warned = true;
  }
}

export const readProgress = () => readMap<Progress>(PROGRESS);
export const readActivity = () => readMap<number>(ACTIVITY);
export const readMediaStatus = () => readMap<Status>(STATUS);

export function lessonHref(slug: string, index?: number, savedAt?: number) {
  const page = slug.startsWith('local-') ? 'studio.html?lesson=' + encodeURIComponent(slug.slice(6)) : encodeURIComponent(slug) + '.html';
  return index == null || index < 0 ? page : page + '#s=' + index + (savedAt ? '&saved=' + savedAt : '');
}

export function linkIndex(lesson: Lesson) {
  const sentence = /^#s=(\d+)(?:&saved=(\d+))?$/.exec(location.hash);
  if (sentence) {
    const index = +sentence[1];
    // Re-check the saved German locally if the lesson has since been re-segmented.
    if (sentence[2]) {
      const match = (s: {slug?: string; createdAt: number; index?: number}) =>
        s.slug === lesson.slug && s.index === index && s.createdAt === +sentence[2];
      const text = useSentences.getState().sentences.find(match)?.de || useNotebook.getState().words.find(match)?.example;
      if (text && lesson.sentences[index]?.de !== text) {
        const updated = lesson.sentences.findIndex(s => s.de === text);
        return updated < 0 ? undefined : updated;
      }
    }
    if (lesson.sentences[index]) return index;
  }
  const story = /^#story-(\d+)$/.exec(location.hash);
  return story ? lesson.stories[+story[1] - 1]?.from : undefined;
}

function localDay() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function persist(lesson: Lesson, completed?: boolean, seconds = 0, visited?: Set<number>) {
  const { slug, date, sentences } = lesson;
  const { active, time, duration } = usePlayer.getState();
  const map = readProgress();
  const previous = map[slug];
  const title = lesson.title || lesson.stories.find(s => s.vocab.length)?.title || lesson.stories[0]?.title || date;
  const index = Math.max(0, active);
  const seen = new Set([...(previous?.visited ?? []), ...(visited ?? [])]);
  if (active >= 0) seen.add(active);
  map[slug] = {
    slug, date, title, time, duration: duration || lesson.duration || 0,
    index, total: sentences.length, updatedAt: Date.now(),
    completed: completed ?? previous?.completed ?? false,
    seconds: (previous?.seconds ?? 0) + seconds, visited: [...seen],
  };
  writeMap(PROGRESS, map);
  if (seconds > 0) {
    const day = localDay();
    const activity = readActivity();
    activity[day] = (activity[day] ?? 0) + seconds;
    writeMap(ACTIVITY, activity);
  }
  recent.set({ slug, date, title, t: time });
  window.dispatchEvent(new CustomEvent('dd-progress', { detail: map[slug] }));
}

export function setCompleted(lesson: Lesson, completed: boolean) {
  persist(lesson, completed);
}

/** Accumulate only advancing media, excluding seeks, pauses and buffering.
 *  Merely opening a lesson or following a link leaves recent study untouched. */
export function trackProgress(lesson: Lesson) {
  let seconds = 0;
  let changed = false;
  let lastWrite = performance.now();
  let lastTick = lastWrite;
  const visited = new Set<number>();
  const flush = () => {
    if (!changed) return;
    persist(lesson, undefined, seconds, visited);
    changed = false;
    visited.clear();
    seconds = 0;
    lastWrite = performance.now();
  };
  const unsubscribe = usePlayer.subscribe((p, before) => {
    if (!lesson.local && ((p.failed && !before.failed) || (p.ready && !before.ready))) {
      const status = readMediaStatus();
      status[lesson.slug] = p.failed ? 'failed' : 'available';
      writeMap(STATUS, status);
    }
    const now = performance.now();
    if (p.playing && !before.playing) lastTick = now;
    if (p.playing && before.playing && p.time !== before.time) {
      const elapsed = (now - lastTick) / 1000;
      const advanced = (p.time - before.time) / (p.el?.playbackRate || 1);
      if (advanced > 0 && advanced <= elapsed + 0.4) seconds += Math.min(elapsed, advanced);
      lastTick = now;
    }
    if (p.playing || p.selection !== before.selection) {
      changed = true;
      if (p.active >= 0) visited.add(p.active);
    }
    if (p.el?.ended && p.el.duration > 0 && !p.playing && changed) {
      persist(lesson, true, seconds, visited);
      changed = false;
      seconds = 0;
      visited.clear();
    }
    if (!p.playing || now - lastWrite > 4000) flush();
  });
  const visibility = () => { if (document.hidden) flush(); };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    unsubscribe();
    window.removeEventListener('pagehide', flush);
    document.removeEventListener('visibilitychange', visibility);
    flush();
  };
}
