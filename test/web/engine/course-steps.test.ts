// @vitest-environment node

import { expect, test } from 'vitest';
import stepsOf from '../../../tools/steps.js';
import shared from '../../steps-cases.json';

/* The API works out the steps, and has to pass the same cases: api/tests/Gandrius.Domain.Tests/Course/StepPlanTests.cs. */

test('the course file has the steps that the API makes', () => {
  const topics = shared.levels.flatMap((level, i) => level.map((topic) => ({ ...topic, level: i + 1 })));

  const startsWith = (kind: string) => (id: string) => id.startsWith(kind);
  const steps = stepsOf(topics, startsWith('d-'), startsWith('s-')).flat();

  expect(steps.map(({ topicId, level, ...step }) => step)).toEqual(shared.steps);
  expect(steps.at(-1)).toMatchObject({ topicId: 'darbai', level: 2 });
});
