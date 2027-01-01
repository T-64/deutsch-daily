import type { Lesson, Gloss } from './data';

export interface Token { text: string; key?: string }

const LETTER = /[A-Za-zÄÖÜäöüß]/;
const WORD_CHAR = /[A-Za-zÄÖÜäöüß-]/;

// Keep the lookup tied to a token position. The same spelling can occur twice
// in a sentence, or have different meanings in two identical subtitle lines.
type Context = { keys: Map<number, string>; gloss: Map<string, Gloss> };
const contexts = new WeakMap<Lesson['sentences'][number], Context>();
function context(sentence: Lesson['sentences'][number]): Context {
  const cached = contexts.get(sentence);
  if (cached) return cached;
  const keys = new Map<number, string>();
  const gloss = new Map<string, Gloss>();
  const text = sentence.de;
  const tokens = [...text.matchAll(/[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß-]*/g)];
  function bind(offset: number, word: string, zh: string, pos: string, source: Gloss['source'] = 'context') {
    const key = 'sense:' + pos + ':' + word + (source === 'ai' ? ':' + zh : '');
    keys.set(offset, key);
    gloss.set(key, { word, zh, pos, source });
  }
  for (const sense of sentence.senses ?? []) {
    const token = tokens.find(t => t[0] === sense.form);
    if (token) bind(token.index, sense.word, sense.zh, sense.pos, 'ai');
  }
  for (const token of tokens) {
    if (token[0] === 'Macht' && token.index > 0 && !/[:!?]$/.test(text.slice(0, token.index).trim())) {
      bind(token.index, 'die Macht, Mächte', '权力；势力', 'Substantiv');
    }
  }
  // Spoken abbreviations in the subtitles are sometimes written with spaces.
  for (const match of text.matchAll(/\b(z)\.\s*(B)\.|\b(d)\.\s*(h)\.|\b(u)\.\s*(a)\./gi)) {
    const [word, zh] = match[1] ? ['zum Beispiel', '例如，比如'] :
      match[3] ? ['das heißt', '也就是说'] : ['unter anderem', '其中包括，等等'];
    bind(match.index, word, zh, 'Abkürzung');
    bind(match.index + match[0].length - 2, word, zh, 'Abkürzung');
  }
  // Match only the words in the expression, leaving intervening adverbs and
  // objects independently clickable. Separable prefixes must end their clause.
  const patterns: [RegExp, string, string, string][] = [
    [/\b(es)\s+(geht|ging)\s+(?:(?:dabei|hier|auch|vor allem|jetzt|heute|zum Beispiel|wieder|nur)\s+)*(um)\b(?!\s+\d+\s*Uhr)/gi,
      'es geht um + Akk.', '涉及，关于，谈的是…', 'Wendung'],
    [/\b(gibt|gab)\s+(es)\b/gi, 'es gibt + Akk.', '有，存在', 'Wendung'],
    [/\b(darum)\s+(geht|ging)\s+(es)\b/gi, 'darum geht es', '说的就是这件事', 'Wendung'],
    [/\b(es)\s+(gibt|gab)\b/gi, 'es gibt + Akk.', '有，存在', 'Wendung'],
    [/\b(in)\s+(der)\s+(Nähe)\s+(von)\b/gi, 'in der Nähe von + Dat.', '在…附近', 'Wendung'],
    [/\b(zum)\s+(Beispiel)\b/gi, 'zum Beispiel', '例如，比如', 'Wendung'],
    [/\b(greift|greifen|griff|griffen)\b[^.!?,;:]*?\b(an)(?=\s*[,.;:!?]|$)/gi, 'angreifen', '攻击，袭击', 'Trennbares Verb'],
    [/\b(findet|finden|fand|fanden)\b[^.!?,;:]*?\b(statt)(?=\s*[,.;:!?]|$)/gi, 'stattfinden', '举行，发生', 'Trennbares Verb'],
    [/\b(fängt|fangen|fing|fingen)\b[^.!?,;:]*?\b(an)(?=\s*[,.;:!?]|$)/gi, 'anfangen', '开始', 'Trennbares Verb'],
    [/\b(arbeitet|arbeiten|arbeitete|arbeiteten)\b[^.!?,;:]*?\b(zusammen)(?=\s*[,.;:!?]|$)/gi, 'zusammenarbeiten', '合作，共同工作', 'Trennbares Verb'],
    [/\b(schränkt|schränken|schränkte|schränkten)\b[^.!?,;:]*?\b(ein)(?=\s*[,.;:!?]|$)/gi, 'einschränken', '限制，缩减', 'Trennbares Verb'],
  ];
  for (const [pattern, word, zh, pos] of patterns) {
    for (const match of text.matchAll(pattern)) {
      let cursor = 0;
      for (const [i, part] of match.slice(1).entries()) {
        const offset = i === match.length - 2 ? match[0].lastIndexOf(part) : match[0].indexOf(part, cursor);
        cursor = offset + part.length;
        bind(match.index + offset, word, zh, pos);
      }
    }
  }
  const result = { keys, gloss };
  contexts.set(sentence, result);
  return result;
}

export function makeTokenizer(lesson: Lesson) {
  const phrases = [...(lesson.phrases || [])].sort((a, b) => b.length - a.length).map(p => [p, p.toLowerCase()] as const);
  const lookupKey = (surface: string) => {
    const key = surface.toLowerCase();
    return typeof lesson.form_to_key[key] === 'string' ? lesson.form_to_key[key] : key;
  };
  const cache = new Map<string, Token[]>();
  return (text: string, index?: number): Token[] => {
    const cacheKey = index == null ? text : index + ':' + text;
    const hit = cache.get(cacheKey);
    if (hit) return hit;
    const sentence = index == null ? undefined : lesson.sentences[index];
    const meanings = sentence && context(sentence);
    const out: Token[] = [];
    const lower = text.toLowerCase();
    let i = 0;
    while (i < text.length) {
      if (!meanings?.keys.has(i) && (i === 0 || !LETTER.test(text[i - 1]))) {
        const ph = phrases.find(([, low]) => lower.startsWith(low, i) && !LETTER.test(text[i + low.length] || ''));
        if (ph) {
          const s = text.slice(i, i + ph[0].length);
          out.push({ text: s, key: meanings?.keys.get(i) ?? lookupKey(s) });
          i += ph[0].length;
          continue;
        }
      }
      let j = i + 1;
      if (LETTER.test(text[i])) {
        while (j < text.length && WORD_CHAR.test(text[j])) j++;
        const s = text.slice(i, j);
        out.push({ text: s, key: meanings?.keys.get(i) ?? lookupKey(s) });
      } else {
        while (j < text.length && !LETTER.test(text[j])) j++;
        out.push({ text: text.slice(i, j) });
      }
      i = j;
    }
    cache.set(cacheKey, out);
    return out;
  };
}

export function glossFor(lesson: Lesson, userGloss: Record<string, { word: string; zh: string; pos: string; example: string }>, key: string, index?: number): Gloss | null {
  const sentence = index == null ? undefined : lesson.sentences[index];
  const contextual = sentence && context(sentence);
  const u = userGloss[key];
  if (u?.zh) return { ...u, source: 'user' };
  const meaning = contextual?.gloss.get(key);
  if (meaning) return meaning;
  if (index != null && !lesson.local) {
    const section = lesson.stories.find(s => s.from <= index && index <= s.to);
    const word = section?.vocab.find(w => w.key === key);
    if (word?.zh) return { word: word.lemma, zh: word.zh, pos: word.pos, example: word.example_de, source: 'editorial' };
  }
  return lesson.gloss[key]?.zh ? lesson.gloss[key] : null;
}
