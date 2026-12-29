import { RouterProvider } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { createAppRouter } from './app/router';
import { type Course, ServicesProvider, type Sound } from './app/services';
import { createSound, loadClips } from './audio/sound';
import { loadCourse } from './engine/course';
import { judge } from './engine/judge';
import { createProgressStore, type ProgressSource, useProgressStore } from './engine/progress-store';
import { ErrorPage } from './pages/ErrorPage';
import { LoadingPage } from './pages/LoadingPage';

type Loaded = { course: Course; sound: Sound; store: ProgressSource };

async function load(): Promise<Loaded> {
  const [course, clips] = await Promise.all([loadCourse(), loadClips()]);
  const store = createProgressStore({ course });
  const effectsOn = () => store.getSnapshot().progress.soundEffects;
  return { course, store, sound: createSound({ course, clips, effectsOn }) };
}

// Once for the whole app, so not inside a component.
const loading = load();
const router = createAppRouter();

export function App() {
  const [loaded, setLoaded] = useState<Loaded | 'failed' | null>(null);
  useEffect(() => {
    loading.then(setLoaded, () => setLoaded('failed'));
  }, []);
  if (!loaded) return <LoadingPage />;
  if (loaded === 'failed') return <ErrorPage onRetry={() => location.reload()} />;
  return <Pages {...loaded} />;
}

function Pages({ course, sound, store }: Loaded) {
  const progress = useProgressStore(store);
  return (
    <ServicesProvider services={{ course, sound, progress, judge }}>
      <RouterProvider router={router} />
    </ServicesProvider>
  );
}
