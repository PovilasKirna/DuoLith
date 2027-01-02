using System.Text.Json.Serialization;
using DrillForm = Gandrius.Domain.Grammar.Drills.DrillForm;

namespace Gandrius.Api.Course;

// The web client's types are generated from these, so the names and shapes are the ones it uses.

/// <summary>What the learning path needs. The lines come with each lesson.</summary>
internal sealed record CourseOverview(int Version, IReadOnlyList<Level> Levels);

/// <summary>What practice, My words and the placement test choose from.</summary>
internal sealed record CourseItems(int Version, IReadOnlyList<Item> Items);

internal sealed record Level(int Number, string Name, IReadOnlyList<Topic> Topics);

/// <param name="Lessons">In order, ending with the review.</param>
internal sealed record Topic(
    string Id, string Name, string Translation, string Grammar, IReadOnlyList<Lesson> Lessons);

/// <summary>A step on the path. It's called a lesson from when each step was one.</summary>
/// <param name="Id">"raides-1", or "raides-r" for the review. It stays the same in every version.</param>
/// <param name="Parts">
/// How many lessons it takes to finish the step. Only the live course is sure to have it: a browser can still have a copy of
/// one lesson or topic from before there were parts.
/// </param>
/// <param name="ItemIds">From the second Practice of a topic on, the lines of the ones before come last.</param>
internal sealed record Lesson(
    string Id, string Name, LessonKind Kind, int Parts, IReadOnlyList<string> ItemIds, string TopicId, int Level);

/// <summary>New lines, Practice of them ("variations"), a reminder of the topic before, or the test ("review").</summary>
[JsonConverter(typeof(JsonStringEnumConverter<LessonKind>))]
internal enum LessonKind
{
    [JsonStringEnumMemberName("new")]
    New,

    [JsonStringEnumMemberName("variations")]
    Variations,

    [JsonStringEnumMemberName("reminder")]
    Reminder,

    [JsonStringEnumMemberName("review")]
    Review,
}

/// <summary>Everything needed to play a lesson without a connection, apart from the sound.</summary>
/// <param name="Items">The lines of the lesson, in order.</param>
/// <param name="WrongOptions">Words from outside the lesson, to offer as wrong answers.</param>
internal sealed record LessonContent(
    int Version, Lesson Lesson, IReadOnlyList<Item> Items, IReadOnlyList<Item> WrongOptions);

/// <summary>What the notes page of a topic shows.</summary>
/// <param name="Items">Every line that the topic teaches, in order. Practice sentences aren't in it.</param>
internal sealed record TopicNotes(int Version, Topic Topic, IReadOnlyList<Item> Items);

/// <summary>What the page of a word shows, besides the word itself.</summary>
/// <param name="Forms">
/// One for a noun, and one for each gender of an adjective, its own first. Empty for other words, and in a version from
/// before words had pages.
/// </param>
/// <param name="Uses">The sentences and drills that say it, in any form, in the order of the course.</param>
internal sealed record WordNotes(int Version, IReadOnlyList<WordForms> Forms, IReadOnlyList<WordUse> Uses);

/// <param name="Form">As the line says it, in small letters: "senos" for senas.</param>
internal sealed record WordUse(string ItemId, string Form);

/// <param name="One">Null for a word that's taught in the plural, such as Kalėdos.</param>
/// <param name="Many">Null for a name, such as Lietuva.</param>
internal sealed record WordForms(Gender Gender, CaseForms? One, CaseForms? Many);

[JsonConverter(typeof(JsonStringEnumConverter<Gender>))]
internal enum Gender
{
    [JsonStringEnumMemberName("masculine")]
    Masculine,

    [JsonStringEnumMemberName("feminine")]
    Feminine,
}

internal sealed record CaseForms(
    string Nominative,
    string Genitive,
    string Dative,
    string Accusative,
    string Instrumental,
    string Locative,
    string Vocative);

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(Word), "word")]
[JsonDerivedType(typeof(Phrase), "phrase")]
[JsonDerivedType(typeof(Drill), "drill")]
[JsonDerivedType(typeof(Table), "table")]
[JsonDerivedType(typeof(Pair), "pair")]
[JsonDerivedType(typeof(Number), "number")]
[JsonDerivedType(typeof(Talk), "talk")]
internal abstract record Item(string Id, string Lt, string En);

/// <param name="Syllables">Null until somebody has said which one is louder.</param>
internal sealed record Word(string Id, string Lt, string En, Syllables? Syllables) : Item(Id, Lt, En);

/// <param name="Parts">In small letters: "šy", "krep", "šis".</param>
/// <param name="Louder">Which of them is said louder, from 0.</param>
internal sealed record Syllables(IReadOnlyList<string> Parts, int Louder);

internal sealed record Phrase(
    string Id, string Lt, string En, IReadOnlyList<string> Alternatives, IReadOnlyList<string> Decoys) : Item(Id, Lt, En);

/// <param name="Lt">Holds the answer in square brackets: "Kava be cukr[aus]."</param>
/// <param name="Form">The case or time it trains. Null for a letter, and in a version from before drills had one.</param>
/// <param name="Use">
/// Why the form is needed: a word such as "be", a meaning such as "tool", or the person of a verb, such as "1sg".
/// </param>
internal sealed record Drill(
    string Id,
    string Lt,
    string En,
    IReadOnlyList<DrillOption> Options,
    string Tip,
    DrillForm? Form,
    string? Use,
    Syllables? Syllables) : Item(Id, Lt, En);

/// <param name="Name">The form it is, such as "genitive", or null for a letter.</param>
internal sealed record DrillOption(string Text, string? Name);

/// <param name="Lt">The verb as a dictionary has it: "gerti".</param>
/// <param name="Form">The time that the table is about.</param>
/// <param name="Forms">For aš, tu, jis and ji, mes and jūs, in this order.</param>
/// <param name="Decoys">Other forms of the verb, for wrong tiles.</param>
internal sealed record Table(
    string Id, string Lt, string En, DrillForm Form, IReadOnlyList<string> Forms, IReadOnlyList<string> Decoys) : Item(Id, Lt, En);

/// <param name="Swapped">The wrong answer, the other way round: "The dog sees the cat."</param>
/// <param name="Question">"Who sees whom?"</param>
/// <param name="Who">The word whose picture does it. It can be from another lesson, and only its picture is needed.</param>
/// <param name="Whom">The word for the other picture.</param>
/// <param name="Form">The case that says whom.</param>
internal sealed record Pair(
    string Id,
    string Lt,
    string En,
    string Swapped,
    string Question,
    string Who,
    string Whom,
    string Tip,
    DrillForm Form) : Item(Id, Lt, En);

/// <param name="Shows">What it means, in digits: "15 €", "3:30" or "15".</param>
/// <param name="Decoys">Three others that are easy to mix up with it.</param>
/// <param name="Question">Such as "How much is it?"</param>
/// <param name="Tip">Null when there's nothing to say about it.</param>
internal sealed record Number(
    string Id, string Lt, string En, string Shows, IReadOnlyList<string> Decoys, string Question, string? Tip) : Item(Id, Lt, En);

/// <summary>A short talk. Each lesson asks one of its questions.</summary>
/// <param name="Lt">Everything that's said in it.</param>
/// <param name="En">What it's called: "At the café".</param>
internal sealed record Talk(
    string Id,
    string Lt,
    string En,
    IReadOnlyList<TalkPerson> People,
    IReadOnlyList<TalkTurn> Turns,
    IReadOnlyList<TalkQuestion> Questions) : Item(Id, Lt, En);

/// <param name="Name">In English: "The waiter".</param>
/// <param name="Voice">Who reads it aloud, such as "rima".</param>
internal sealed record TalkPerson(string Name, string Voice);

/// <param name="Who">The name of one of the people.</param>
internal sealed record TalkTurn(string Who, string Lt, string En);

/// <param name="Question">In English.</param>
/// <param name="Answer">In Lithuanian when it's a reply, and in English otherwise. The wrong ones too.</param>
/// <param name="ReplyTo">The line before the one that's asked for, from 1. Null for a question about the talk.</param>
internal sealed record TalkQuestion(string Question, string Answer, IReadOnlyList<string> Wrong, int? ReplyTo);

/// <param name="Versions">Those that are known the way they were written, from the first to the last.</param>
/// <param name="Live">Null before the first release.</param>
/// <param name="LastFromGit">Later ones were made in the admin panel. Null while the course still comes from git.</param>
internal sealed record CourseReleases(IReadOnlyList<int> Versions, int? Live, int? LastFromGit);
