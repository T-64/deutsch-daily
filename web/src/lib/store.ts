import { create } from 'zustand';
import { toast } from 'sonner';
import { persist, createJSONStorage } from 'zustand/middleware';

/* ---------- preferences ---------- */
export type Theme = 'system' | 'light' | 'dark';
export type ZhMode = 'hidden' | 'current' | 'all';
export type PlayMode = 'flow' | 'stop' | 'loop';

interface Prefs {
  theme: Theme;
  scale: number; // index into SCALES
  zh: ZhMode;
  mode: PlayMode;
  rate: number;
  pauseSeconds: number;
  repetitions: number;
  audioOnly: boolean;
  follow: boolean;
  set: (p: Partial<Omit<Prefs, 'set'>>) => void;
}
export const SCALES = [0.88, 0.94, 1, 1.08, 1.18];

const safeStorage = createJSONStorage(() => ({
  getItem(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  setItem(key, value) {
    try { localStorage.setItem(key, value); } catch { toast.error('Einstellungen gelten nur für diese Sitzung.'); }
  },
  removeItem(key) {
    try { localStorage.removeItem(key); } catch { toast.error('Einstellungen konnten nicht entfernt werden.'); }
  },
}));

export const RATES = [0.75, 1, 1.25, 1.5];

export const usePrefs = create<Prefs>()(
  persist(
    set => ({ theme: 'system', scale: 2, zh: 'current', mode: 'flow', rate: 1, pauseSeconds: 0, repetitions: 0, audioOnly: false, follow: true, set: p => set(p) }),
    { name: 'dd-prefs-v3', storage: safeStorage, partialize: ({ set: _s, ...rest }) => rest,
      merge: (persisted, initial) => {
        const prefs = { ...initial, ...(persisted as Partial<Prefs>) };
        if (!RATES.includes(prefs.rate)) prefs.rate = prefs.rate === 0.5 ? 0.75 : 1;
        return prefs;
      } },
  ),
);

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
}

/* ---------- notebook (shares the `dd-basket` key and item shape with the first front end) ---------- */
export interface Word {
  key: string;
  word: string;
  zh: string;
  pos: string;
  example: string;
  exampleZh: string;
  date: string;
  topic: string;
  source: string;
  createdAt: number;
  manual: boolean;
  slug?: string;
  index?: number;
  mastered?: boolean;
  reviewedAt?: number;
}
const BASKET = 'dd-basket';
const GLOSS = 'dd-user-gloss';
const SENTENCES = 'dd-sentences-v1';

type PersonalGloss = Pick<Word, 'word' | 'zh' | 'pos' | 'example'>;
export interface SavedSentence {
  slug: string;
  index: number;
  de: string;
  zh: string;
  date: string;
  topic?: string;
  createdAt: number;
}
export interface Collection {
  words: Word[];
  userGloss: Record<string, PersonalGloss>;
  sentences: SavedSentence[];
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

// Keep the original keys for old clients. Do not update the UI when a write fails.
// A custom definition and its card (or a whole import) must succeed together.
function commit(change: Partial<Collection>) {
  const prior: [string, string | null][] = [];
  try {
    for (const [key, value] of [[BASKET, change.words], [GLOSS, change.userGloss], [SENTENCES, change.sentences]] as const) {
      if (value === undefined) continue;
      const previous = localStorage.getItem(key);
      localStorage.setItem(key, JSON.stringify(value));
      prior.push([key, previous]);
    }
  } catch {
    try {
      for (const [key, value] of prior.reverse()) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
    } catch { reloadCollection(); }
    toast.error('Nicht gespeichert', { description: 'Bitte prüfe den freien Speicher und die Website-Einstellungen.' });
    return false;
  }
  const { sentences, ...notebook } = change;
  if (sentences) useSentences.setState({ sentences });
  if (notebook.words || notebook.userGloss) useNotebook.setState(notebook);
  return true;
}

type Entry = Partial<Word> & Pick<Word, 'key' | 'word' | 'zh'>;

function normalize(b: Entry & {exampleDe?: string}): Word {
  return {
    key: String(b.key), word: String(b.word), zh: String(b.zh ?? ''), pos: String(b.pos ?? ''),
    example: String(b.example ?? b.exampleDe ?? ''), exampleZh: String(b.exampleZh ?? ''),
    date: String(b.date ?? ''), topic: String(b.topic ?? ''), source: String(b.source ?? ''),
    createdAt: Number(b.createdAt) || 0, manual: Boolean(b.manual),
    slug: typeof b.slug === 'string' ? b.slug : undefined,
    index: Number.isSafeInteger(b.index) ? b.index : undefined,
    mastered: Boolean(b.mastered), reviewedAt: Number(b.reviewedAt) || 0,
  };
}

function personal(b: PersonalGloss): PersonalGloss {
  const { word, zh, pos, example } = b;
  return { word, zh, pos, example };
}

function wordList() {
  const raw = read<Entry[]>(BASKET, []);
  return Array.isArray(raw) ? raw.filter(w => w?.key && w.word).map(normalize) : [];
}

function sentenceList() {
  const raw = read<SavedSentence[]>(SENTENCES, []);
  return Array.isArray(raw) ? raw.filter(validSentence) : [];
}

function glossary() {
  const saved = read<Collection['userGloss']>(GLOSS, {});
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
}

interface Notebook {
  words: Word[];
  userGloss: Collection['userGloss'];
  upsert: (w: Entry, custom?: boolean) => boolean;
  remove: (keys: string[]) => void;
  reorder: (keys: string[]) => void;
}

export const useNotebook = create<Notebook>()((_set, get) => ({
  words: wordList(),
  userGloss: glossary(),
  upsert: (w, custom = false) => {
    const words = [...get().words];
    const i = words.findIndex(x => x.key === w.key);
    const card = normalize({ ...words[i], ...w, createdAt: words[i]?.createdAt || Date.now() });
    if (i >= 0) words[i] = card;
    else words.unshift(card);
    return commit(custom ? { words, userGloss: { ...get().userGloss, [w.key]: personal(card) } } : { words });
  },
  remove: keys => {
    const removing = new Set(keys);
    const before = get().words;
    const words = before.filter(w => !removing.has(w.key));
    if (words.length === before.length || !commit({ words })) return;
    toast('Gelöscht · ' + (before.length - words.length), {
      action: { label: 'Rückgängig', onClick: () => {
        const restored = [...get().words];
        const present = new Set(restored.map(w => w.key));
        before.forEach((w, index) => {
          if (removing.has(w.key) && !present.has(w.key)) restored.splice(index, 0, w);
        });
        commit({ words: restored });
      } },
    });
  },
  reorder: keys => {
    const byKey = new Map(get().words.map(w => [w.key, w]));
    if (keys.length !== byKey.size || new Set(keys).size !== byKey.size || !keys.every(k => byKey.has(k))) return;
    commit({ words: keys.map(k => byKey.get(k)!) });
  },
}));

export const useSentences = create<{
  sentences: SavedSentence[];
  toggle: (s: Omit<SavedSentence, 'createdAt'>) => boolean;
}>()((_set, get) => ({
  sentences: sentenceList(),
  toggle: s => {
    const old = get().sentences;
    const exists = old.find(v => v.slug === s.slug && v.index === s.index);
    if (!exists) return commit({ sentences: [{ ...s, createdAt: Date.now() }, ...old] });
    if (!commit({ sentences: old.filter(v => v !== exists) })) return false;
    toast('Satz entfernt', { action: { label: 'Rückgängig', onClick: () => {
      const current = get().sentences;
      if (!current.some(v => v.slug === s.slug && v.index === s.index)) commit({ sentences: [exists, ...current] });
    } } });
    return true;
  },
}));

function reloadCollection() {
  useNotebook.setState({ words: wordList(), userGloss: glossary() });
  useSentences.setState({ sentences: sentenceList() });
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (!e.key || [BASKET, GLOSS, SENTENCES].includes(e.key)) reloadCollection();
  });
  window.addEventListener('pageshow', e => { if (e.persisted) reloadCollection(); });
}

function validSentence(s: SavedSentence) {
  return s && typeof s.slug === 'string' && typeof s.de === 'string' && typeof s.zh === 'string'
    && typeof s.date === 'string' && (s.topic == null || typeof s.topic === 'string')
    && Number.isSafeInteger(s.index) && s.index >= 0 && Number.isFinite(s.createdAt);
}

export function backup() {
  const { words, userGloss } = useNotebook.getState();
  return { format: 'dd-notebook-v1', words, userGloss, sentences: useSentences.getState().sentences };
}

export function restore(data: ReturnType<typeof backup>) {
  const { words, sentences, userGloss } = data;
  if (data.format !== 'dd-notebook-v1' || !Array.isArray(words) || !Array.isArray(sentences)
    || !userGloss || typeof userGloss !== 'object' || Array.isArray(userGloss)
    || !words.every(w => w && typeof w.key === 'string' && w.key && typeof w.word === 'string' && w.word && typeof w.zh === 'string')
    || !sentences.every(validSentence)
    || !Object.values(userGloss).every(g => g && [g.word, g.zh, g.pos, g.example].every(t => typeof t === 'string'))) {
    throw new Error('Ungültige Sicherung');
  }

  // Existing local edits win. Re-importing the same file is safe.
  const current = backup();
  const byWord = new Map(current.words.map(w => [w.key, w]));
  const bySentence = new Map(current.sentences.map(s => [s.slug + ':' + s.index, s]));
  for (const w of words) if (!byWord.has(w.key)) byWord.set(w.key, normalize(w));
  for (const s of sentences) {
    const id = s.slug + ':' + s.index;
    if (!bySentence.has(id)) bySentence.set(id, s);
  }
  return commit({ words: [...byWord.values()], sentences: [...bySentence.values()], userGloss: { ...userGloss, ...current.userGloss } });
}

export const recent = {
  get: () => read<{ slug: string; date: string; title: string; t?: number } | null>('dd-recent-lesson', null),
  set: (v: { slug: string; date: string; title: string; t?: number }) => { try { localStorage.setItem('dd-recent-lesson', JSON.stringify(v)); } catch { /* optional hint */ } },
};

/* ---------- per-lesson subtitle offset chosen by the viewer (seconds, + = subtitles later) ---------- */
interface SyncState { offsets: Record<string, number>; setOffset: (slug: string, d: number) => void }
export const useSync = create<SyncState>()(
  persist(
    set => ({
      offsets: {},
      setOffset: (slug, d) => set(s => {
        const offsets = { ...s.offsets };
        if (Math.abs(d) < 0.001) delete offsets[slug];
        else offsets[slug] = Math.round(d * 100) / 100;
        return { offsets };
      }),
    }),
    { name: 'dd-sync-v1', storage: safeStorage, partialize: ({ offsets }) => ({ offsets }) as SyncState },
  ),
);
