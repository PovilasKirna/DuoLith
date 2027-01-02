using System.Diagnostics;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar.Drills;

namespace Gandrius.Api.Course;

internal static class CourseMapping
{
    public static CourseOverview ToOverview(this Release release) => new(
        release.Number,
        [
            .. release.Course.Levels.Select(level => new Level(
                level.Number, level.Name, [.. level.Topics.Select(topic => ToTopic(topic, release.Course))])),
        ]);

    public static CourseItems ToItems(this Release release) => new(
        release.Number, [.. release.Course.Lines.Select(ToItem)]);

    public static LessonContent ToLessonContent(this Release release, Domain.Course.Lesson lesson) => new(
        release.Number,
        ToLesson(lesson),
        [.. release.Course.LinesOf(lesson).Select(ToItem)],
        [.. release.Course.WrongOptionsFor(lesson).Select(ToItem)]);

    public static TopicNotes ToTopicNotes(this Release release, ReleasedTopic topic) => new(
        release.Number,
        ToTopic(topic, release.Course),
        [.. release.Course.LinesTaughtIn(topic).Select(ToItem)]);

    public static WordNotes ToWordNotes(this Release release, ReleasedLine line) => new(
        release.Number,
        [.. (line.Word?.Forms ?? []).Select(ToForms)],
        [
            .. (line.Word?.Uses ?? []).Where(use => release.Course.FindLine(use.LineId) is not null)
                .Select(use => new WordUse(use.LineId, use.Form)),
        ]);

    private static WordForms ToForms(Domain.Course.WordForms forms) => new(
        forms.Gender is Domain.Grammar.Gender.Feminine ? Gender.Feminine : Gender.Masculine,
        forms.One is { } one ? ToForms(one) : null,
        forms.Many is { } many ? ToForms(many) : null);

    private static CaseForms ToForms(Domain.Grammar.CaseForms forms) => new(
        forms.Nominative,
        forms.Genitive,
        forms.Dative,
        forms.Accusative,
        forms.Instrumental,
        forms.Locative,
        forms.Vocative);

    private static Topic ToTopic(ReleasedTopic topic, ReleasedCourse course) => new(
        topic.Id, topic.Name, topic.Translation, topic.Grammar, [.. course.LessonsOf(topic).Select(ToLesson)]);

    private static Lesson ToLesson(Domain.Course.Lesson lesson) => new(
        lesson.Id,
        lesson.Name,
        lesson.Kind switch
        {
            Domain.Course.LessonKind.New => LessonKind.New,
            Domain.Course.LessonKind.Variations => LessonKind.Variations,
            Domain.Course.LessonKind.Reminder => LessonKind.Reminder,
            Domain.Course.LessonKind.Review => LessonKind.Review,
            _ => throw new UnreachableException(),
        },
        lesson.Parts,
        lesson.LineIds,
        lesson.TopicId,
        lesson.LevelNumber);

    private static Syllables? ToSyllables(string? text) =>
        text is not null && Domain.Course.Syllables.Read(text) is var (parts, louder) ? new Syllables(parts, louder) : null;

    public static Item ToItem(this ReleasedLine line) => line.Content switch
    {
        Domain.Course.Word word => new Word(line.Id, word.Text, word.Translation, ToSyllables(word.Syllables)),
        Domain.Course.Phrase phrase =>
            new Phrase(line.Id, phrase.Text, phrase.Translation, phrase.Alternatives, phrase.Decoys),
        WrittenDrill drill => new Drill(
            line.Id,
            drill.Text,
            drill.Translation,
            [.. drill.Options.Select(option => new DrillOption(option.Text, option.Name))],
            drill.Tip,
            line.Aim?.Form,
            line.Aim?.Use,
            ToSyllables(drill.Syllables)),
        FilledTable table => new Table(line.Id, table.Text, table.Translation, table.Form, table.Forms, table.Decoys),
        FinishedPair pair => new Pair(
            line.Id, pair.Text, pair.Translation, pair.Swapped, pair.Question, pair.Who, pair.Whom, pair.Tip, DrillForm.Accusative),
        FinishedNumber number => new Number(
            line.Id, number.Text, number.Translation, number.Shows, number.Decoys, number.Question, number.Tip),
        Domain.Course.Talk talk => new Talk(
            line.Id,
            string.Join(' ', talk.Turns.Select(turn => turn.Text)),
            talk.Translation,
            [.. talk.People.Select(person => new TalkPerson(person.Name, person.Voice))],
            [.. talk.Turns.Select(turn => new TalkTurn(turn.Who, turn.Text, turn.Translation))],
            [
                .. talk.Questions.Select(question => new TalkQuestion(
                    talk.TextOf(question), talk.AnswerTo(question), question.Wrong, (question as ReplyQuestion)?.ReplyTo)),
            ]),
        _ => throw new UnreachableException($"Release line {line.Id} isn't finished"),
    };
}
