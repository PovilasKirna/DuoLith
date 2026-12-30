import type { Page } from '@playwright/test';

/** What docs/design/guidelines.md says about buttons, measured on the page. Returns what doesn't fit. */
export const checkButtons = (page: Page) =>
  page.evaluate(() => {
    const GAP = 16;
    const HEIGHT = 54;
    const found: string[] = [];
    const isOff = (is: number, should: number) => Math.abs(is - should) > 0.6;
    const buttons = [...document.querySelectorAll<HTMLElement>('[data-slot=button], [data-slot=row]')]
      .filter((button) => button.checkVisibility())
      .map((button) => {
        const { top, bottom, left, right } = button.getBoundingClientRect();
        // The edge is the shadow: "<colour> 0px 5px 0px 0px".
        const edge = Number(getComputedStyle(button).boxShadow.match(/ 0px (\d+)px 0px/)?.[1] ?? 0);
        const name = `“${button.getAttribute('aria-label') ?? button.textContent}”`;
        return {
          button,
          name,
          top,
          bottom,
          left,
          right,
          edge,
          isFull: button.dataset.size === 'default',
          isRow: button.dataset.slot === 'row',
        };
      });

    for (const { button, name, isRow } of buttons) {
      if (isRow) continue; // Its text may have as many lines as it needs.
      const texts = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      while (texts.nextNode()) {
        range.selectNodeContents(texts.currentNode);
        const lines = new Set([...range.getClientRects()].map((line) => Math.round(line.top)));
        if (lines.size > 1) found.push(`${name} has ${lines.size} lines`);
      }
      if (button.textContent && button.scrollWidth > button.clientWidth)
        found.push(`${name} is too wide for its button`);
    }

    const full = buttons.filter((one) => one.isFull || one.isRow);
    for (const { name, top, bottom, isRow } of full)
      if (!isRow && isOff(bottom - top, HEIGHT)) found.push(`${name} is ${bottom - top} high`);
    for (const [n, below] of full.entries()) {
      const above = full[n - 1];
      if (!above || above.right <= below.left || below.right <= above.left) continue;
      const [ours, theirs] = [below, above].map(({ button }) => button.closest('[role=dialog]'));
      if (ours !== theirs) continue; // One lies over the other.
      const gap = below.top - above.bottom - above.edge;
      const isStack = below.button.parentElement?.dataset.slot === 'buttons';
      const isNext = isStack && below.button.previousElementSibling === above.button;
      // Elsewhere, more room means that something else is between them.
      if ((isNext || gap < 2 * GAP) && isOff(gap, GAP))
        found.push(`${gap} between ${above.name} and ${below.name}`);
    }
    return found;
  });
