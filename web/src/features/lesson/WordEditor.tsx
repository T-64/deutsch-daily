import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { type Word, useNotebook } from '@/lib/store';

export const inputCls = 'h-10 w-full rounded-xl border border-line-2 bg-bg-2 px-3 text-sm text-fg placeholder:text-faint outline-none transition focus:border-accent focus:ring-4 focus:ring-accent-soft';
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1 text-xs text-muted">{label}{children}</label>;
}

export function WordEditor({ editing, close }: { editing: Word | 'new'; close: () => void }) {
  const card = editing === 'new' ? null : editing;
  const upsert = useNotebook(s => s.upsert);
  return (
    <form className="grid gap-3" onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const get = (name: string) => String(f.get(name) || '').trim();
      const word = get('word'), zh = get('zh');
      if (!word || !zh) { toast.error('Bitte Wort und Bedeutung ausfüllen.'); return; }
      const key = card?.key ?? word.toLocaleLowerCase('de-DE');
      if (!card && useNotebook.getState().words.some(w => w.key === key)) {
        toast.error('Dieses Wort steht bereits in deiner Merkliste.');
        return;
      }
      if (!upsert({ key, word, zh, example: get('example'), exampleZh: get('exampleZh'),
        pos: get('pos'), source: 'user', manual: card?.manual ?? true }, true)) return;
      close();
      toast.success(word, { description: 'Gespeichert' });
    }}>
      <Field label="Wort"><input name="word" lang="de" required autoFocus defaultValue={card?.word} className={inputCls} placeholder="die Entscheidung" /></Field>
      <Field label="Bedeutung"><input name="zh" required defaultValue={card?.zh} className={inputCls} placeholder="决定" /></Field>
      <Field label="Wortart"><input name="pos" defaultValue={card?.pos} className={inputCls} placeholder="Substantiv" /></Field>
      <Field label="Beispiel"><textarea name="example" lang="de" rows={2} defaultValue={card?.example} className={inputCls + ' h-auto resize-none py-2'} /></Field>
      <Field label="Übersetzung"><textarea name="exampleZh" rows={2} defaultValue={card?.exampleZh} className={inputCls + ' h-auto resize-none py-2'} /></Field>
      <div className="mt-1 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={close}>Abbrechen</Button>
        <Button variant="accent" size="sm" type="submit">Speichern</Button>
      </div>
    </form>
  );
}
