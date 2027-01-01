import * as Popover from '@radix-ui/react-popover';
import { Check, Pencil, Plus, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useNotebook, usePrefs } from '@/lib/store';
import { Field, inputCls } from './WordEditor';
import { Pronounce } from './Pronounce';
import { usePlayer } from '@/lib/player';
import { glossFor } from '@/lib/words';
import { useLesson } from './context';

/* One shared popover; any word in the page opens it via openWord(). */
interface WordTarget { el: HTMLElement; key: string; surface: string; sentence: string; index?: number; sentenceZh?: string; topic: string }
interface WordState { target: WordTarget | null; resume: boolean; open: (t: WordTarget) => void; close: () => void }

export const useWordCard = create<WordState>()((set, get) => ({
  target: null,
  resume: false,
  open: t => {
    const p = usePlayer.getState();
    const wasPlaying = p.el?.paused === false || get().resume;
    p.cancelWait();
    p.el?.pause();
    get().target?.el.removeAttribute('data-open');
    t.el.setAttribute('data-open', '1');
    set({ target: t, resume: wasPlaying });
  },
  close: () => {
    const { target, resume } = get();
    target?.el.removeAttribute('data-open');
    set({ target: null, resume: false });
    if (resume) window.speechSynthesis?.cancel();
    if (resume) usePlayer.getState().el?.play().catch(() => {});
  },
}));

const SOURCE: Record<string, string> = { context: 'Im Kontext', ai: 'Im Kontext · KI', editorial: 'Lektion', dict: 'Wörterbuch', user: 'Eigene' };

function Highlight({ text, word }: { text: string; word: string }) {
  const at = text.indexOf(word);
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<b className="font-semibold text-fg">{word}</b>{text.slice(at + word.length)}</>;
}

export function WordCard() {
  const { lesson } = useLesson();
  const target = useWordCard(s => s.target);
  const close = useWordCard(s => s.close);
  const words = useNotebook(s => s.words);
  const userGloss = useNotebook(s => s.userGloss);
  const upsert = useNotebook(s => s.upsert);
  const showZh = usePrefs(p => p.zh !== 'hidden');
  const [editing, setEditing] = useState(false);
  const anchor = useRef<{ getBoundingClientRect: () => DOMRect }>({ getBoundingClientRect: () => new DOMRect() });

  // Handle quick Escape presses even before the popover finishes mounting.
  useEffect(() => {
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || !useWordCard.getState().target) return;
      event.preventDefault();
      close();
    };
    document.addEventListener('keydown', dismiss, true);
    return () => document.removeEventListener('keydown', dismiss, true);
  }, [close]);
  useEffect(() => { setEditing(false); }, [target]);
  if (target) anchor.current = { getBoundingClientRect: () => target.el.getBoundingClientRect() };

  const g = target ? glossFor(lesson, userGloss, target.key, target.index) : null;
  const saved = target ? words.some(w => w.key === target.key) : false;
  const headword = g?.word || target?.surface || '';

  function save(custom?: { word: string; zh: string; example: string }) {
    if (!target) return;
    const zh = custom?.zh ?? g?.zh ?? '';
    if (!zh) { setEditing(true); return; }
    if (!upsert({
      key: target.key, word: custom?.word ?? headword, zh, pos: g?.pos || '', example: custom?.example ?? target.sentence,
      exampleZh: custom && custom.example !== target.sentence ? '' : target.sentenceZh,
      date: lesson.date, topic: lesson.local ? lesson.title : target.topic, slug: lesson.slug,
      index: target.index, source: custom ? 'user' : g?.source || '',
    }, !!custom)) return;
    toast.success(custom?.word ?? headword, { description: 'Gemerkt' });
    close();
  }

  return (
    <Popover.Root open={!!target} onOpenChange={o => { if (!o) close(); }}>
      <Popover.Anchor virtualRef={anchor} />
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="center"
          sideOffset={10}
          collisionPadding={16}
          onOpenAutoFocus={e => e.preventDefault()}
          aria-label={headword} className="z-50 max-h-[var(--radix-popover-content-available-height)] w-[min(360px,calc(100vw-24px))] overflow-y-auto rounded-2xl shadow-[var(--shadow)] outline-none"
        >
          <motion.div
            key={target?.key}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 520, damping: 36 }}
            className="rounded-2xl border border-line-2 bg-surface/95 p-4 backdrop-blur-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div lang="de" className="font-serif text-[32px] leading-none tracking-[-0.01em] text-fg [overflow-wrap:anywhere]">{headword}</div>
                <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-faint">{[g?.pos, g ? SOURCE[g.source] : ''].filter(Boolean).join(' · ')}</div>
              </div>
              <Pronounce text={target?.surface || headword} />
              <Popover.Close asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Schließen" className="-mr-1.5 -mt-1"><X /></Button>
              </Popover.Close>
            </div>

            {target && target.surface.toLowerCase() !== headword.split(',')[0].toLowerCase() && (
              <p lang="de" className="mt-2 text-sm text-muted">Im Text · <span className="font-medium text-fg">{target.surface}</span></p>
            )}
            {!editing ? (
              <>
                <p className={g?.zh ? 'mt-3 text-[17px] text-fg' : 'mt-3 text-faint'}>{g?.zh || 'Kein Eintrag im lokalen Wörterbuch.'}</p>
                {target?.sentence && (
                  <p lang="de" className="mt-3 border-l-2 border-line-2 pl-3 text-[14px] leading-relaxed text-fg-2">
                    <Highlight text={target.sentence} word={target.surface} />
                  </p>
                )}
                {showZh && target?.sentenceZh && <p className="mt-1 pl-3 text-xs leading-relaxed text-muted">{target.sentenceZh}</p>}
                <div className="mt-4 flex justify-end gap-2">
                  {g?.zh && <Button variant="ghost" size="icon-sm" aria-label="Bearbeiten" onClick={() => setEditing(true)}><Pencil /></Button>}
                  <Button variant={saved ? 'secondary' : 'accent'} size="sm" onClick={() => save()} disabled={saved}>
                    {saved ? <><Check />Gemerkt</> : g?.zh ? <><Plus />Merken</> : <><Pencil />Bedeutung ergänzen</>}
                  </Button>
                </div>
              </>
            ) : (
              <form
                className="mt-3 grid gap-2.5"
                onSubmit={e => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const word = String(f.get('word') || '').trim();
                  const zh = String(f.get('zh') || '').trim();
                  if (word && zh) save({ word, zh, example: String(f.get('example') || '').trim() });
                }}
              >
                <Field label="Wort"><input name="word" defaultValue={headword} lang="de" required className={inputCls} /></Field>
                <Field label="Bedeutung"><input name="zh" defaultValue={g?.zh || ''} required autoFocus className={inputCls} /></Field>
                <Field label="Beispiel"><textarea name="example" defaultValue={target?.sentence} lang="de" rows={2} className={inputCls + ' resize-none py-2'} /></Field>
                <div className="mt-1 flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Abbrechen</Button>
                  <Button variant="accent" size="sm" type="submit">Speichern</Button>
                </div>
              </form>
            )}
          </motion.div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
