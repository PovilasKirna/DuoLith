/**
 * All tabs share the cookie that a code needs, so the code of one tab ends those of the others. Each code gets an id. The
 * browser remembers the last one, and the tab its own. Without storage, both are missing and the tab just tries.
 */
const KEY = 'gandrius-code-id';

export function markCodeSent() {
  forgetCode();
  try {
    const id = `${Date.now()} ${Math.random()}`;
    localStorage.setItem(KEY, id);
    sessionStorage.setItem(KEY, id);
  } catch {
    // Neither may stay alone.
    forgetCode();
  }
}

export function forgetCode() {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch {
    // There's nothing to forget.
  }
}

export function wasReplaced() {
  try {
    return localStorage.getItem(KEY) !== sessionStorage.getItem(KEY);
  } catch {
    return false;
  }
}
