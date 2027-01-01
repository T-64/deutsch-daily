import { toast } from 'sonner';
import { create } from 'zustand';
import type { Sentence } from './data';
import { usePrefs } from './store';

interface Seg { i: number; a: number; b: number }
interface Region { a: number; b?: number }

interface PlayerState {
  el: HTMLVideoElement | null;
  segs: Seg[];
  time: number;
  duration: number;
  buffered: number;
  playing: boolean;
  ready: boolean;
  failed: boolean;
  active: number;
  target: number;
  started: boolean;
  selection: number;
  shift: number;
  region: Region | null;
  waiting: boolean;
  stage: HTMLElement | null;
  fullscreen: boolean;
  attach: (el: HTMLVideoElement | null) => void;
  prepare: (s: Sentence[], shift: number, time: number, index?: number) => void;
  setShift: (d: number) => void;
  setStage: (el: HTMLElement | null) => void;
  toggleFullscreen: () => void;
  toggle: () => void;
  playFrom: (i: number) => void;
  select: (i: number, play: boolean) => void;
  step: (d: number) => void;
  replay: () => void;
  seekRatio: (r: number) => void;
  markRegion: () => void;
  resetMode: () => void;
  retry: () => void;
  restart: () => void;
  cancelWait: () => void;
}

function segments(sentences: Sentence[], shift: number) {
  return sentences.flatMap((s, i) => s.start == null ? [] : [{
    i, a: Math.max(0, s.start + shift), b: (s.end ?? s.start) + shift,
  }]).filter(s => s.b > s.a).sort((x, y) => x.a - y.a);
}
function segAt(segs: Seg[], t: number) {
  let k = -1;
  for (const s of segs) {
    if (s.a <= t + 0.001) k = s.i;
    else break;
  }
  return k;
}
const segByIndex = (segs: Seg[], i: number) => segs.find(s => s.i === i);

function play(el: HTMLVideoElement) {
  el.play().catch(e => {
    if (!el.error && e.name !== 'AbortError') toast.error('Wiedergabe nicht möglich. Bitte erneut starten.');
  });
}

const initial = {
  time: 0, duration: 0, buffered: 0, playing: false, ready: false, failed: false,
  active: -1, target: -1, started: false, shift: 0, fullscreen: false, selection: 0,
  region: null, waiting: false,
};

export const usePlayer = create<PlayerState>()((set, get) => {
  let detach: (() => void) | null = null;
  let base: Sentence[] = [];
  let resume = false;
  let repetitions = 0;
  let timer = 0;
  let frame = 0;
  let stopped = -1;

  function cancelWait() {
    clearTimeout(timer);
    if (get().waiting) set({ waiting: false });
  }
  function resetMode() {
    cancelWait();
    stopped = -1;
    repetitions = 0;
    set({ target: get().active, region: null });
  }
  function seek(t: number, index?: number, user = true) {
    const { el, segs, selection, region, failed } = get();
    if (user) {
      cancelWait();
      stopped = -1;
      repetitions = 0;
    }
    const active = index ?? segAt(segs, t);
    if (el && !failed && el.readyState >= 1) el.currentTime = t;
    set({
      time: t, active, target: active, started: true, selection: selection + Number(user),
      region: region?.b != null && (t < region.a || t >= region.b) ? null : region,
    });
  }
  // timeupdate typically fires only four times a second. Check stepped boundaries
  // every animation frame too, without rendering the entire player on each frame.
  function boundary(el: HTMLVideoElement) {
    const { segs, target, region } = get();
    const { mode, repetitions: limit, pauseSeconds } = usePrefs.getState();
    if (el.seeking || el.paused) return false;
    if (region?.b != null) {
      if (el.currentTime < region.b) return false;
      seek(region.a, undefined, false);
      return true;
    }
    if (mode === 'flow' || region) return false;
    const pos = segs.findIndex(s => s.i === target);
    if (pos < 0) return false;
    const segment = segs[pos];
    const end = Math.min(segment.b, segs[pos + 1]?.a ?? Infinity);
    if (el.currentTime < end) return false;
    if (mode === 'loop' && (!limit || ++repetitions < limit)) {
      seek(segment.a, target, false);
      return true;
    }
    el.pause();
    stopped = target;
    seek(Math.max(segment.a, end - 0.02), target, false);
    if (mode === 'stop' && pauseSeconds && segs[pos + 1]) {
      set({ waiting: true });
      timer = window.setTimeout(() => get().playFrom(segs[pos + 1].i), pauseSeconds * 1000);
    }
    return true;
  }
  function tick() {
    const { el } = get();
    if (!el || el.paused) return;
    if (get().target < 0 && usePrefs.getState().mode !== 'flow') {
      const current = segAt(get().segs, el.currentTime);
      if (current >= 0) set({ target: current, active: current });
    }
    if (get().region?.b != null || usePrefs.getState().mode !== 'flow') boundary(el);
    if (!el.paused) frame = requestAnimationFrame(tick);
  }
  function onTime() {
    const { el, segs, target, region } = get();
    if (!el || el.readyState < 1 || boundary(el)) return;
    const t = el.currentTime;
    const active = segAt(segs, t);
    const buffered = el.buffered.length && el.duration ? el.buffered.end(el.buffered.length - 1) / el.duration : 0;
    set({ time: t, active, buffered, target: usePrefs.getState().mode === 'flow' || region || target < 0 ? active : target });
  }

  return {
    ...initial, el: null, segs: [], stage: null,
    cancelWait, resetMode,
    prepare: (s, shift, time, index) => {
      cancelWait();
      resume = false;
      stopped = -1;
      repetitions = 0;
      base = s;
      const segs = segments(s, shift);
      const active = index ?? segAt(segs, time);
      set({ ...initial, segs, active, target: active, shift, time, started: time > 0 || index != null });
    },
    attach: el => {
      detach?.();
      detach = null;
      set({ el, ready: false, failed: false, playing: false });
      if (!el) return;
      const loaded = () => {
        const { time } = get();
        el.playbackRate = usePrefs.getState().rate;
        if (time > 0 && time < el.duration) el.currentTime = time;
        set({ duration: Number.isFinite(el.duration) ? el.duration : 0, ready: true, failed: false });
        if (resume) { resume = false; play(el); }
      };
      const failed = () => {
        cancelWait();
        resume = false;
        set({ failed: true, playing: false, ready: false });
      };
      const events: [string, () => void][] = [
        ['timeupdate', onTime],
        ['seeked', onTime],
        ['loadedmetadata', loaded],
        ['durationchange', () => { if (Number.isFinite(el.duration)) set({ duration: el.duration }); }],
        ['play', () => {
          cancelWait();
          set({ playing: true, started: true });
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(tick);
        }],
        ['pause', () => {
          cancelAnimationFrame(frame);
          set({ playing: false, time: el.error ? get().time : el.currentTime });
        }],
        ['ended', () => {
          const { region, target } = get();
          if (region?.b != null) { seek(region.a); play(el); return; }
          const { mode, repetitions: limit } = usePrefs.getState();
          const last = segByIndex(get().segs, target);
          if (mode === 'loop' && last && (!limit || ++repetitions < limit)) {
            seek(last.a, target, false);
            play(el);
            return;
          }
          set({ time: el.currentTime, playing: false });
        }],
        ['error', failed],
      ];
      events.forEach(([e, f]) => el.addEventListener(e, f));
      detach = () => {
        cancelWait();
        cancelAnimationFrame(frame);
        events.forEach(([e, f]) => el.removeEventListener(e, f));
        // Layout cleanup runs before removal, even when the pause event is still queued.
        resume = !el.paused && !el.ended;
        if (get().ready) set({ time: el.currentTime });
        el.pause();
      };
      if (el.error) failed();
      else if (el.readyState >= 1) loaded();
    },
    retry: () => {
      const { el } = get();
      if (!el) return;
      set({ failed: false, ready: false });
      el.load();
    },
    restart: () => {
      resetMode();
      seek(0);
    },
    setShift: d => {
      const shift = Math.round(d * 100) / 100;
      set({ shift, segs: segments(base, shift) });
      onTime();
    },
    setStage: stage => set({ stage }),
    toggleFullscreen: () => {
      const { stage, el, failed } = get();
      if (!el || failed) return;
      if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
      if (stage?.requestFullscreen) { stage.requestFullscreen().catch(() => {}); return; }
      (el as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.();
    },
    markRegion: () => {
      const { el, region } = get();
      if (!el || !get().ready) return;
      const t = el.currentTime;
      if (!region) { resetMode(); set({ region: { a: t } }); return; }
      if (region.b != null || t <= region.a + 0.2) { resetMode(); return; }
      set({ region: { a: region.a, b: t } });
      seek(region.a);
      play(el);
    },
    toggle: () => {
      const { el, segs, failed } = get();
      if (!el || failed) return;
      if (!el.paused) { el.pause(); return; }
      const k = segAt(segs, get().time);
      if (stopped >= 0 && usePrefs.getState().mode !== 'flow') {
        const next = segs[segs.findIndex(s => s.i === stopped) + 1];
        if (next) { get().playFrom(next.i); return; }
        stopped = -1;
        seek(0);
      } else set({ target: k });
      play(el);
    },
    select: (i, start) => {
      const { el, segs, failed } = get();
      const seg = segByIndex(segs, i);
      if (seg && el && !failed) {
        seek(seg.a, i);
        if (start) play(el);
      } else {
        cancelWait();
        el?.pause();
        set({ active: i, time: seg?.a ?? get().time, started: true, selection: get().selection + 1 });
        if (start && seg && !failed) {
          const frame = document.querySelector<HTMLIFrameElement>('[data-youtube]');
          frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [seg.a, true] }), 'https://www.youtube.com');
        }
      }
    },
    playFrom: i => get().select(i, true),
    step: d => {
      const { segs, active, time } = get();
      if (!segs.length || get().failed) return;
      const cur = active >= 0 ? active : segAt(segs, time);
      const pos = segs.findIndex(s => s.i === cur);
      const next = segs[Math.max(0, Math.min(segs.length - 1, (pos < 0 ? -1 : pos) + d))];
      if (next) get().playFrom(next.i);
    },
    replay: () => {
      const { active, segs } = get();
      get().playFrom(active >= 0 ? active : segs[0]?.i ?? 0);
    },
    seekRatio: r => {
      const { el, failed } = get();
      if (!el?.duration || failed) return;
      seek(r * el.duration);
    },
  };
});

if (typeof document !== 'undefined') {
  document.addEventListener('fullscreenchange', () => {
    const { stage } = usePlayer.getState();
    usePlayer.setState({ fullscreen: !!stage && document.fullscreenElement === stage });
  });
}

usePrefs.subscribe((s, prev) => {
  const p = usePlayer.getState();
  if (s.mode !== prev.mode || s.pauseSeconds !== prev.pauseSeconds || s.repetitions !== prev.repetitions) p.resetMode();
  if (p.el && p.el.playbackRate !== s.rate) p.el.playbackRate = s.rate;
});
