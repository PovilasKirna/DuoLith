import { useState } from 'react';
import { Button } from '@/ui/Button';

/** @param copied What to do with it now. */
export function CopyButton({ text, copied, children }: { text: string; copied: string; children: string }) {
  const [result, setResult] = useState<string | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult(copied);
    } catch {
      setResult('Your browser didn’t allow that. Select it and copy it by hand.');
    }
  }
  return (
    <>
      <Button variant="secondary" size="sm" onClick={copy}>
        {children}
      </Button>
      <p
        role="status"
        className="col-span-full empty:hidden text-balance text-center text-muted leading-snug"
      >
        {result}
      </p>
    </>
  );
}
