import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Backdrop } from '@/components/Backdrop';
import { usePrefsEffects } from '@/components/shell';
import { readPage } from '@/lib/data';
import { usePrefs } from '@/lib/store';
import { AboutPage } from '@/pages/AboutPage';
import { HomePage } from '@/pages/HomePage';
import { MotionConfig } from 'motion/react';
import { OpenPage } from '@/pages/OpenPage';
import { ArchivePage } from '@/pages/ArchivePage';
import { StatsPage } from '@/pages/StatsPage';
import './styles.css';

const LessonPage = lazy(() => import('@/pages/LessonPage').then(m => ({ default: m.LessonPage })));
const StudioPage = lazy(() => import('@/pages/StudioPage').then(m => ({ default: m.StudioPage })));
const NotebookPage = lazy(() => import('@/pages/NotebookPage').then(m => ({ default: m.NotebookPage })));
const page = readPage();

function App() {
  usePrefsEffects();
  const theme = usePrefs(p => p.theme);
  const toastTheme = theme === 'system' ? 'system' : theme;
  return (
    <TooltipProvider delayDuration={350}>
      <Backdrop />
      <MotionConfig reducedMotion="user">
      <Suspense fallback={<div className="dd-container py-20 text-muted" role="status">Laden …</div>}>
      {page.page === 'archive' && <ArchivePage items={page.items} />}
      {page.page === 'notebook' && <NotebookPage items={page.items} />}
      {page.page === 'stats' && <StatsPage items={page.items} />}
      {page.page === 'studio' && <StudioPage />}
      {page.page === 'home' && <HomePage items={page.items} />}
      {page.page === 'lesson' && <LessonPage lesson={page.lesson} />}
      {page.page === 'open' && <OpenPage items={page.items} />}
      {page.page === 'about' && <AboutPage />}
      </Suspense>
      </MotionConfig>
      <Toaster position="bottom-center" theme={toastTheme} offset={88} toastOptions={{ classNames: { toast: '!rounded-2xl !border-line-2 !bg-surface !text-fg !shadow-[var(--shadow)]', description: '!text-muted' } }} />
    </TooltipProvider>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
