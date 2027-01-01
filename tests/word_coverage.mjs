// Use the same phrase boundaries and lookup precedence as WordCard, without user entries.
import { readFileSync } from 'node:fs';
import { makeTokenizer, glossFor } from '../web/src/lib/words.ts';

function payload(slug) {
  const html = readFileSync(new URL('../docs/' + slug + '.html', import.meta.url), 'utf8');
  return JSON.parse(html.match(/<script id="dd-data"[^>]*>(.*?)<\/script>/s)[1]);
}

const missing = new Map();
let count = 0, hits = 0, untimed = 0;
for (const {slug} of payload('archive').items) {
  const {lesson} = payload(slug);
  const tokenize = makeTokenizer(lesson);
  for (const [i, sentence] of lesson.sentences.entries()) {
    if (sentence.start == null) untimed++;
    for (const {key} of tokenize(sentence.de, i)) {
      if (!key) continue;
      count++;
      if (glossFor(lesson, {}, key, i)?.zh) hits++;
      else missing.set(key, (missing.get(key) || 0) + 1);
    }
  }
}
console.log('Dictionary hits', hits, '/', count, count ? (100 * hits / count).toFixed(1) + '%' : '');
console.log('Sentences without timestamps', untimed);
console.log('Top missing terms', [...missing].sort((a,b) => b[1] - a[1]).slice(0, 15));
