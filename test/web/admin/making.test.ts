import { expect, test, vi } from 'vitest';
import { makeRecording } from '@/admin/making';
import { type HowMade, orderOf } from '@/admin/order';
import { NotAccepted, PanelClosed, type RecordingMade } from '@/api/admin';
import { line } from './lines';

const how: HowMade = { voice: 'rima', way: 'alone', reads: 'Labas!', meaning: '' };
const order = orderOf(how, 'Labas!');
const { recording } = line('a', 'Labas!', 'Hi!');
const done: RecordingMade = { recording, problem: null, credits: 6 };
const notYet: RecordingMade = { recording: null, problem: null, credits: 6 };

/** Time only goes by while it waits. */
function server(...answers: (RecordingMade | Error)[]) {
  let now = 0;
  const send = vi.fn(async () => {
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    if (!answer || answer instanceof Error) throw answer;
    return answer;
  });
  const wait = async (ms: number) => {
    now += ms;
  };
  return { send, wait, clock: () => now };
}

test('after a dropped connection it asks for the same one again', async () => {
  const options = server(new TypeError('Failed to fetch'), notYet, done);
  expect(await makeRecording(order, options)).toBe(done);
  expect(options.send.mock.calls).toEqual([[order], [order], [order]]);
});

test('it gives up at some point, without saying that nothing was made', async () => {
  const options = server(notYet);
  expect(await makeRecording(order, options)).toBeNull();
});

test('once it’s stopped, it only waits for one that the server knows', async () => {
  const isStopped = () => true;
  const unknown = server(new TypeError('Failed to fetch'), done);
  expect(await makeRecording(order, { ...unknown, isStopped })).toBeNull();
  expect(unknown.send).toHaveBeenCalledTimes(1);
  expect(await makeRecording(order, { ...server(notYet, done), isStopped })).toBe(done);
});

test.each([new PanelClosed('sign-in'), new NotAccepted('400')])(
  'asking again doesn’t help: %s',
  async (error) => {
    const options = server(error);
    await expect(makeRecording(order, options)).rejects.toBe(error);
    expect(options.send).toHaveBeenCalledTimes(1);
  },
);
