import type { Lesson, Gloss, Vocab } from './data';
import { safeHttpUrl, youtubeId, type Pair } from './subtitles.mjs';

export const STORAGE_KEY = 'dd-local-lessons-v1';
export const LIMIT = 20;
export interface Course {
  id: string;
  title: string;
  sourceUrl: string;
  mediaUrl: string;
  mediaName: string;
  cues: Pair[];
  createdAt: number;
  updatedAt: number;
  version: 1;
}

export function asCourse(raw: Partial<Course>, imported = false): Course {
  if (!raw || typeof raw.title !== 'string' || !raw.title.trim() || !Array.isArray(raw.cues) || !raw.cues.length || raw.cues.length > 2000) {
    throw new Error('Ungültiges Lektionsformat.');
  }
  let previous = -1;
  const cues = raw.cues.map(({de, zh, start, end}) => {
    if (typeof de !== 'string' || !de.trim() || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || start < previous) {
      throw new Error('Ungültige Zeitmarke oder leerer Untertitel.');
    }
    previous = start;
    return {start, end, de, zh: String(zh || '')};
  });
  const now = Date.now();
  return {
    id: !imported && raw.id ? raw.id : (crypto.randomUUID?.() || now + '-' + Math.random().toString(36).slice(2)),
    title: raw.title.trim().slice(0,120), sourceUrl: safeHttpUrl(raw.sourceUrl ?? ''),
    mediaUrl: safeHttpUrl(raw.mediaUrl ?? ''), mediaName: String(raw.mediaName ?? ''),
    cues, createdAt: !imported && raw.createdAt ? raw.createdAt : now, updatedAt: now, version: 1,
  };
}

export function readLibrary(): Course[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(raw) || !raw.every(c => c && typeof c.id === 'string' && Array.isArray(c.cues))) throw new Error();
    return raw;
  } catch {
    throw new Error('Deine Bibliothek konnte nicht gelesen werden. Sie wurde nicht verändert.');
  }
}

export function saveLibrary(next: Course[], previous: Course[]) {
  if (next.length > LIMIT) throw new Error('Die Bibliothek ist voll. Exportiere und entferne zuerst eine Lektion.');
  if (JSON.stringify(readLibrary()) !== JSON.stringify(previous)) {
    throw new Error('Die Bibliothek wurde in einem anderen Tab geändert. Bitte neu laden.');
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    throw new Error('Nicht gespeichert. Bitte prüfe den freien Speicher und die Browser-Einstellungen.');
  }
}

export function backup(course: Course | Course[]) {
  const blob = new Blob([JSON.stringify(course, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (Array.isArray(course) ? 'Deutsch-Daily-Studio' : course.title.replace(/[^\p{L}\p{N}._-]+/gu,'-')) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

type Dictionary = Record<string,Omit<Gloss,'source'>>;
export async function dictionary(): Promise<Dictionary> {
  const response = await fetch('dictionary.json');
  if (!response.ok) throw new Error();
  return response.json();
}

export function toLesson(course: Course, media: string, audio: boolean, dict: Dictionary): Lesson {
  const {id, title, sourceUrl, cues} = course;
  const gloss: Lesson['gloss'] = Object.create(null);
  const form_to_key: Lesson['form_to_key'] = Object.create(null);
  const suggestions = new Map<string, Vocab>();
  for (const s of cues) {
    for (const m of s.de.matchAll(/[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß-]*/g)) {
      const key = m[0].toLowerCase();
      const entry = dict[key];
      if (!entry?.zh) continue;
      const lemma = entry.word?.toLowerCase() || key;
      gloss[lemma] = {...entry,source:'dict'};
      form_to_key[key] = lemma;
      if (suggestions.size < 6 && !suggestions.has(lemma) && lemma.length >= 5 &&
          /^(Substantiv|Verb|Adjektiv)$/.test(entry.pos) && !entry.zh.includes('的屈折')) {
        suggestions.set(lemma, {key: lemma, lemma: entry.word, zh: entry.zh, pos: entry.pos, example_de: s.de, example_zh: s.zh});
      }
    }
  }
  const mp4 = media || course.mediaUrl;
  return {
    slug:'local-'+id, title, local:true, kind:'video', show:'Studio', source_url:sourceUrl,
    date:new Date(course.createdAt).toISOString().slice(0,10), level:'',
    note: !mp4 && course.mediaName ? 'Lokale Datei erneut auswählen · ' + course.mediaName : '',
    video: {mp4, page:sourceUrl, embed:'', youtube:mp4 ? '' : youtubeId(sourceUrl), audio:media ? audio : /\.(mp3|wav|m4a|ogg)([?#]|$)/i.test(mp4)},
    sentences:cues, duration:cues[cues.length-1].end, gloss, form_to_key, phrases:[],
    stories:[{title, title_zh:'', from:0, to:cues.length-1, vocab:[...suggestions.values()],grammar:[],background:''}],
  };
}
