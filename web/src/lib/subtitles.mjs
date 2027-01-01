const MAX_CUES = 2000;

function parseTimestamp(value) {
  const match = String(value || '').trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[,.](\d{1,3}))?$/);
  if (!match) return null;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millis = Number((match[4] || '').padEnd(3, '0'));
  if (minutes > 59 || seconds > 59) return null;
  return hours * 3600 + minutes * 60 + seconds + millis / 1000;
}

function plainText(value) {
  const clean = String(value || '').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g,' ').trim();
  if (typeof document === 'undefined') return clean;
  const box = document.createElement('textarea');
  box.innerHTML = clean.replace(/</g, '&lt;');
  return box.value;
}

function parseTimedText(raw) {
  const normalized = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];
  const blocks = normalized.split(/\n{2,}/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n').map(line => line.trim()).filter(Boolean);
    if (!lines.length || /^(WEBVTT|NOTE|STYLE|REGION)(\s|$)/i.test(lines[0])) continue;
    const timingIndex = lines.findIndex(line => line.includes('-->'));
    if (timingIndex < 0) continue;
    const timing = lines[timingIndex].split('-->');
    const start = parseTimestamp(timing[0]);
    const endToken = (timing[1] || '').trim().split(/\s+/)[0];
    const end = parseTimestamp(endToken);
    const text = plainText(lines.slice(timingIndex + 1).join(' '));
    if (start === null || end === null || end <= start || !text) continue;
    cues.push({ start, end, text });
    if (cues.length > MAX_CUES) throw new Error(`Maximal ${MAX_CUES} Untertitel pro Datei.`);
  }
  return cues.sort((a, b) => a.start - b.start || a.end - b.end);
}

function parsePlainLines(raw) {
  return String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map(line => line.trim()).filter(Boolean);
}

function overlap(a, b) {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

function pairCues(deCues, translationRaw) {
  if (!translationRaw || !String(translationRaw).trim()) {
    return deCues.map(cue => ({ ...cue, de: cue.text, zh: '' }));
  }
  const timed = parseTimedText(translationRaw);
  if (!timed.length) {
    const lines = parsePlainLines(translationRaw);
    if (lines.length !== deCues.length) {
      throw new Error(`Bitte pro Untertitel eine Zeile angeben (${lines.length} statt ${deCues.length}).`);
    }
    return deCues.map((cue, index) => ({ ...cue, de: cue.text, zh: lines[index] }));
  }
  if (timed.length === deCues.length && timed.every((t,i) => overlap(t,deCues[i]) > 0)) {
    return deCues.map((cue, index) => ({ ...cue, de: cue.text, zh: timed[index].text }));
  }
  const pairs = deCues.map(cue => {
    const matches = timed.filter(item => overlap(cue, item) > 0 || Math.abs(item.start - cue.start) < 0.35);
    return { ...cue, de: cue.text, zh: matches.map(item => item.text).join('') };
  });
  const covered = pairs.filter(pair => pair.zh).length / Math.max(1, pairs.length);
  if (covered < 0.8) {
    throw new Error(`Nur ${Math.round(covered * 100)}% der Zeitmarken stimmen überein. Bitte prüfe die Untertitel.`);
  }
  return pairs;
}

const NON_TERMINALS = new Set(['bzw.', 'ca.', 'd.h.', 'dr.', 'etc.', 'nr.', 'prof.', 'u.a.', 'usw.', 'z.b.']);

function endsSentence(text) {
  const value = String(text || '').trim().replace(/[»”"')\]]+$/, '');
  if (/[!?…]$/.test(value)) return true;
  if (!value.endsWith('.')) return false;
  const token = value.split(/\s+/).at(-1).toLowerCase();
  return !NON_TERMINALS.has(token) && !/^\d+\.$/.test(token) && !/^(?:[a-zäöüß]\.){1,3}$/.test(token);
}

function coalesceSentencePairs(pairs) {
  const output = [];
  let current = null;
  pairs.forEach((cue, index) => {
    if (!current) current = { start: cue.start, end: cue.end, de: cue.de.trim(), zh: cue.zh.trim() };
    else {
      current.end = cue.end;
      current.de += (/^[,.;:!?…]/.test(cue.de) ? '' : ' ') + cue.de.trim();
      current.zh += cue.zh.trim();
    }
    const next = pairs[index + 1];
    const longEnough = current.end - current.start >= 18;
    const gapAfter = next && next.start - cue.end > 1.5;
    if (endsSentence(current.de) || longEnough || gapAfter || !next) {
      output.push(current);
      current = null;
    }
  });
  return output;
}

function youtubeId(raw) {
  try {
    const url = new URL(raw);
    if (url.hostname === 'youtu.be') return url.pathname.split('/').filter(Boolean)[0] || '';
    if (/(^|\.)youtube\.com$/.test(url.hostname)) {
      if (url.pathname === '/watch') return url.searchParams.get('v') || '';
      const match = url.pathname.match(/^\/(?:shorts|embed)\/([^/?]+)/);
      return match ? match[1] : '';
    }
  } catch {}
  return '';
}

function safeHttpUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  const url = new URL(value);
  if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) throw new Error('Nur http:// oder https:// sind erlaubt.');
  return url.href;
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export { parseTimestamp, parseTimedText, pairCues, coalesceSentencePairs, youtubeId, safeHttpUrl, formatTime };
