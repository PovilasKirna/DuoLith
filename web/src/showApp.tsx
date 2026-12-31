import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

export function showApp(root: HTMLElement) {
  root.replaceChildren();
  delete document.documentElement.dataset.app;
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
