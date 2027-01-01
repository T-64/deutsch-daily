import assert from 'node:assert/strict';
import { makeTokenizer, glossFor } from '../web/src/lib/words.ts';

const lesson = {
  stories: [], phrases: [], form_to_key: {},
  gloss: { macht: { word: 'machen', zh: '做', pos: 'Verb', source: 'dict' } },
  sentences: [
    { de: 'Es geht um Macht.' },
    { de: 'Er macht Musik.' },
    { de: 'Das Treffen findet am Montag statt.' },
    { de: 'Es geht dabei zum Beispiel um Energie.' },
    { de: 'Das Land greift ein anderes Land an.' },
    { de: 'Die Bank ist alt.', senses: [{form:'Bank', word:'die Bank, Bänke', pos:'Substantiv', zh:'长椅'}] },
    { de: 'Die Bank ist alt.', senses: [{form:'Bank', word:'die Bank, Banken', pos:'Substantiv', zh:'银行'}] },
    { de: 'Es geht um 8 Uhr los.' },
    { de: 'Das ist z. B. wichtig.' },
  ],
};
const tokenize = makeTokenizer(lesson);
function meaning(i, form, own = {}) {
  const tokens = tokenize(lesson.sentences[i].de, i);
  assert.equal(tokens.map(t => t.text).join(''), lesson.sentences[i].de);
  const key = tokens.find(t => t.text === form).key;
  return { key, gloss: glossFor(lesson, own, key, i) };
}
assert.equal(meaning(0,'geht').gloss.word, 'es geht um + Akk.');
assert.equal(meaning(0,'geht').key, meaning(0,'um').key);
assert.equal(meaning(0,'Macht').gloss.word, 'die Macht, Mächte');
assert.equal(meaning(1,'macht').gloss.word, 'machen');
assert.equal(meaning(2,'findet').gloss.word, 'stattfinden');
assert.equal(meaning(2,'statt').key, meaning(2,'findet').key);
assert.equal(meaning(3,'Beispiel').gloss.zh, '例如，比如');
assert.equal(meaning(3,'um').gloss.word, 'es geht um + Akk.');
assert.equal(meaning(4,'an').gloss.word, 'angreifen');
assert.equal(meaning(4,'anderes').gloss, null);
assert.equal(meaning(5,'Bank').gloss.zh, '长椅');
assert.equal(meaning(6,'Bank').gloss.zh, '银行');
assert.equal(meaning(7,'um').gloss, null);
assert.equal(meaning(8,'B').gloss.word, 'zum Beispiel');
const own = { [meaning(5,'Bank').key]: {word:'Bank', zh:'长凳', pos:'Substantiv'} };
assert.equal(meaning(5,'Bank',own).gloss.zh, '长凳');
assert.equal(meaning(6,'Bank',own).gloss.zh, '银行');
console.log('Context, separable verbs, homographs and custom glosses OK');
