import art from '@/content/art.json';

const drawings: Record<string, string> = art;

export const hasPicture = (itemId: string) => itemId in drawings;

/** The drawing for a word. Decorative: the word is always written next to it or asked for. */
export function Picture({ itemId, className }: { itemId: string; className?: string }) {
  const drawing = drawings[itemId];
  if (!drawing) return null;
  // Our own drawings, written into the bundle at build time.
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      className={className}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: no outside content
      dangerouslySetInnerHTML={{ __html: drawing }}
    />
  );
}
