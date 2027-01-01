import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { CatalogItem } from './data';
import { readProgress, readMediaStatus, type Progress } from './progress';

const FAVORITES = 'dd-favorites-v1';
function favorites(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES) ?? '[]');
    return Array.isArray(saved) ? saved.filter(s => typeof s === 'string') : [];
  } catch { return []; }
}

export function useCatalog() {
  const [bookmarks, setBookmarks] = useState(favorites);
  const [progress, setProgress] = useState(readProgress);
  const [status, setStatus] = useState(readMediaStatus);
  useEffect(() => {
    const refresh = () => {
      setBookmarks(favorites());
      setProgress(readProgress());
      setStatus(readMediaStatus());
    };
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  function toggle(slug: string) {
    const saved = favorites();
    const next = saved.includes(slug) ? saved.filter(s => s !== slug) : [...saved, slug];
    try {
      localStorage.setItem(FAVORITES, JSON.stringify(next));
      setBookmarks(next);
    } catch { toast.error('Favoriten konnten nicht gespeichert werden.'); }
  }
  return { bookmarks, toggle, progress, status };
}
export type Catalog = ReturnType<typeof useCatalog>;

export function percent(p: Progress) {
  return p.completed ? 100 : Math.min(99, Math.max(0, Math.round(100 * (p.duration ? p.time / p.duration : p.index / Math.max(1, p.total)))));
}

export function recentLessons(items: CatalogItem[], progress: Record<string,Progress>) {
  const slugs = new Set(items.map(item => item.slug));
  try {
    const local = JSON.parse(localStorage.getItem('dd-local-lessons-v1') ?? '[]');
    if (Array.isArray(local)) local.forEach(course => { if (course?.id) slugs.add('local-' + course.id); });
  } catch { /* local library unavailable */ }
  return Object.values(progress).filter(p => p && slugs.has(p.slug)).sort((a,b) => b.updatedAt - a.updatedAt);
}
