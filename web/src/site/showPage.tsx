import { type ReactNode, useEffect } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { progressServer } from '@/api/progress';
import { LinesProvider } from '@/app/services';
import { createSound } from '@/audio/sound';
import { hasStarted } from '@/engine/progress';
import { inTurn } from '@/engine/progress-sync';
import { siteCourse, siteRecordings } from './lines';
import { findPage } from './pages';

// Visitors don't need it, so only a learner loads it.
const loadApp = () => import('@/showApp');

declare global {
  interface Window {
    /** The button that was pressed last, from first-look.js. */
    lastPressed?: HTMLButtonElement;
  }
}

/** Brings a finished page to life: until then, its links work and its exercise doesn't. */
export async function showPage(root: HTMLElement) {
  const page = findPage(location.pathname);
  if (!page) return (await loadApp()).showApp(root);
  const { Page } = page;
  const sound = createSound({ course: siteCourse, recordings: siteRecordings, effectsOn: () => true });
  // From here on, React hears what is pressed.
  const { lastPressed } = window;
  const leave = await new Promise<() => void>((ready) => {
    const content = (
      <LinesProvider course={siteCourse} sound={sound}>
        <Ready onReady={() => ready(() => shown.unmount())}>
          <Page />
        </Ready>
      </LinesProvider>
    );
    const shown = root.hasChildNodes() ? hydrateRoot(root, content) : createRoot(root);
    if (!root.hasChildNodes()) shown.render(content);
  });
  lastPressed?.click();
  if (page.path !== '/' || location.hash === '#guides' || !(await isLearner())) return;
  const { showApp } = await loadApp();
  sound.close();
  leave();
  showApp(root);
}

/** React can't take a page away again before it has taken it over. */
function Ready({ onReady, children }: { onReady: () => void; children: ReactNode }) {
  useEffect(onReady, [onReady]);
  return children;
}

/** A browser can forget what it saved while the cookie is still there. Then they want their path, and not this page. */
async function isLearner() {
  if (!('locks' in navigator)) return false;
  try {
    const progress = await inTurn(progressServer.read);
    return !!progress && hasStarted({ ...progress, start: progress.settings.start });
  } catch {
    return false; // Without the API, the page stays as it is.
  }
}
