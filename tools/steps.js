/* The steps of every topic, for the course file that tests and tools read. The app gets them from the API, where StepPlan.cs
   makes the same ones. Both have to pass test/steps-cases.json. */

/**
 * @param topics Every topic in the order of the course, as { id, level, lessons, practice }, with ids of lines.
 * @param isDrill Whether the line with this id is a drill.
 * @param isTalk Whether it's a talk.
 * @returns The steps of each topic.
 */
module.exports = (topics, isDrill, isTalk) =>
  topics.map(({ id: topicId, level, lessons, practice = [] }, position) => {
    const step = (part, name, kind, parts, itemIds) => ({
      id: `${topicId}-${part}`,
      name,
      kind,
      parts,
      itemIds: [...new Set(itemIds)],
      topicId,
      level,
    });
    const before = topics[position - 1];
    const practised = [];
    const steps = lessons.flatMap((taught, i) => {
      const n = i + 1;
      // A talk comes on top of what the step has without it, and isn't repeated in the ones after it.
      const talks = (practice[i] ?? []).filter(isTalk);
      const sentences = (practice[i] ?? []).filter((id) => !isTalk(id));
      const own = sentences.length ? [...sentences, ...taught.filter(isDrill)] : taught;
      const parts = Math.min(5, 2 + Math.floor(sentences.length / 5));
      const pair = [
        step(n, `Lesson ${n}`, 'new', taught.length < 7 ? 3 : 4, taught),
        step(`p${n}`, `Practice ${n}`, 'variations', parts, [...own, ...talks, ...practised]),
      ];
      practised.push(...own);
      return i === 0 && before
        ? [...pair, step('b', 'Reminder', 'reminder', 2, before.lessons.flat())]
        : pair;
    });
    return [...steps, step('r', 'Review', 'review', 1, [...lessons.flat(), ...practice.flat()])];
  });
