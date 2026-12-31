import { NotAccepted, PanelClosed, type RecordingMade, type RecordingOrder } from '@/api/admin';

const WAIT_MS = 2000;
/** After that, the server also counts it as lost. */
const LONGEST_MS = 150_000;

type Options = {
  send: (order: RecordingOrder) => Promise<RecordingMade>;
  wait?: (ms: number) => Promise<void>;
  clock?: () => number;
};

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Orders one recording, and stays with it until it's there. After a dropped connection it asks again with the same id, which
 * says what became of the first one and never pays twice.
 *
 * @returns Null when the connection was gone for too long. It may be there all the same, so keep the order and ask again.
 */
export async function makeRecording(
  order: RecordingOrder,
  { send, wait = pause, clock = Date.now }: Options,
): Promise<RecordingMade | null> {
  const start = clock();
  do {
    try {
      const made = await send(order);
      if (made.recording || made.problem) return made;
    } catch (error) {
      if (error instanceof PanelClosed || error instanceof NotAccepted) throw error;
    }
    await wait(WAIT_MS);
  } while (clock() - start < LONGEST_MS);
  return null;
}
