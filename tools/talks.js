/* What people hear and are asked in a talk, for the course file that tests and tools read. The app gets it from the API,
   where Talk.cs does the same and also finds mistakes. */

/** "The waiter" starts with a small letter inside a sentence, and a name such as Ona doesn't. */
const insideASentence = (name) => name.replace(/^The /, 'the ');

/** @param talk As in the files of the course. */
module.exports = ({ Translation, People, Turns, Questions }) => ({
  lt: Turns.map(({ Phrase }) => Phrase).join(' '),
  en: Translation,
  people: People.map(({ Name, Voice }) => ({ name: Name, voice: Voice })),
  turns: Turns.map(({ Who, Phrase, Translation }) => ({ who: Who, lt: Phrase, en: Translation })),
  questions: Questions.map(({ Question, Answer, Wrong, 'Reply to': replyTo = null }) => {
    if (replyTo === null) return { question: Question, answer: Answer, wrong: Wrong, replyTo };
    const reply = Turns[replyTo];
    if (!reply) throw Error(`nothing is said after line ${replyTo}`);
    return {
      question: `What does ${insideASentence(reply.Who)} say?`,
      answer: reply.Phrase,
      wrong: Wrong,
      replyTo,
    };
  }),
});
