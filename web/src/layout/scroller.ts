/** What scrolls on a phone, from `Frame`. */
export const SCROLLER = '[data-scroll-restoration-id="page"]';

/** Both the window and the part between the bars. Only one of them can scroll at a time, and the other stays at 0. */
export const scrollersAround = (part: Element | null) =>
  [window, part?.closest(SCROLLER)].filter((scroller) => scroller != null);
