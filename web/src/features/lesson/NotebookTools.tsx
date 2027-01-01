import * as Menu from '@radix-ui/react-dropdown-menu';
import { ArchiveRestore, ChevronDown, Download, FileDown, FileJson, MoreHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { backup, restore, type Word } from '@/lib/store';
import { exportApkg } from '@/lib/anki';

function download(data: string, type: string, ext: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type }));
  link.download = 'deutsch-daily-' + new Date().toISOString().slice(0, 10) + '.' + ext;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

function exportCSV(words: Word[], sentence: boolean) {
  const rows = [
    sentence ? ['Satz', 'Übersetzung', 'Datum', 'Thema'] : ['Wort', 'Bedeutung', 'Wortart', 'Beispiel', 'Übersetzung', 'Datum', 'Thema'],
    ...words.map(w => sentence ? [w.word, w.zh, w.date, w.topic] : [w.word, w.zh, w.pos, w.example, w.exampleZh, w.date, w.topic]),
  ];
  // Quoting alone does not stop spreadsheets from evaluating pasted formulas.
  const field = (value: string) => '"' + (/^\s*[=+@-]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"';
  download('\uFEFF' + rows.map(row => row.map(field).join(',')).join('\r\n'), 'text/csv;charset=utf-8', 'csv');
}

const entry = 'flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm outline-none data-[highlighted]:bg-surface-2 data-[disabled]:opacity-40 [&_svg]:size-4';

export function NotebookTools({ words, showAnki, sentence }: { words: Word[]; showAnki: boolean; sentence: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function importFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 20_000_000) throw new Error();
      const data = JSON.parse(await file.text());
      if (restore(data)) toast.success('Sicherung importiert', { description: 'Vorhandene Einträge bleiben erhalten.' });
    } catch { toast.error('Bitte eine gültige Merkliste als JSON auswählen.'); }
  }

  async function anki() {
    setBusy(true);
    try {
      const n = await exportApkg(words);
      toast.success(n === 1 ? '1 Karte exportiert' : n + ' Karten exportiert');
    } catch { toast.error('Anki-Export fehlgeschlagen. Du kannst die Einträge als CSV speichern.'); }
    finally { setBusy(false); }
  }
  return (
    <>
      <input ref={input} hidden type="file" accept=".json,application/json" aria-label="Sicherung importieren"
        onChange={e => { void importFile(e.target.files?.[0]); e.target.value = ''; }} />
      <Menu.Root>
        <Menu.Trigger asChild>
          <Button variant="outline" aria-label="Export und Sicherung" className="h-10 max-sm:w-10 max-sm:px-0" disabled={busy}>
            <MoreHorizontal className="sm:hidden" /><span className="hidden sm:inline">{busy ? 'Exportiere …' : 'Daten'}</span><ChevronDown className="hidden sm:block" />
          </Button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content align="end" sideOffset={8} collisionPadding={10} className="z-50 min-w-56 rounded-2xl border border-line-2 bg-surface p-1.5 shadow-[var(--shadow)]">
            <Menu.Label className="px-3 py-2 text-xs text-muted">Export · {sentence ? 'Sätze' : 'Wörter'} ({words.length})</Menu.Label>
            <Menu.Item className={entry} disabled={!words.length} onSelect={anki}><Download />Anki (.apkg)</Menu.Item>
            <Menu.Item className={entry} disabled={!words.length} onSelect={() => exportCSV(words, sentence)}><FileDown />Tabelle (.csv)</Menu.Item>
            <Menu.Separator className="my-1 border-t" />
            <Menu.Label className="px-3 py-2 text-xs text-muted">Ganze Merkliste</Menu.Label>
            <Menu.Item className={entry} onSelect={() => download(JSON.stringify(backup()), 'application/json', 'json')}><FileJson />Als JSON sichern</Menu.Item>
            <Menu.Item className={entry} onSelect={() => input.current?.click()}><ArchiveRestore />JSON importieren</Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {showAnki && (
        <Button variant="accent" className="h-10" aria-label="Anki exportieren" title="Als .apkg herunterladen"
          disabled={!words.length || busy} onClick={anki}>
          <Download />Anki <span className="tabular text-xs opacity-80">{words.length}</span>
        </Button>
      )}
    </>
  );
}
