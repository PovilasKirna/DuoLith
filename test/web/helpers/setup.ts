import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(cleanup);

// The code input looks there for the icon of a password manager. jsdom has no layout.
if (typeof document !== 'undefined') document.elementFromPoint ??= () => null;
