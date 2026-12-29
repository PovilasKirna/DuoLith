import { Button } from './ui/Button';
import { Stork } from './ui/Stork';

export function App() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-items-center gap-6 p-6">
      <Stork label="Gandrius the stork" />
      <Button>Start</Button>
    </main>
  );
}
