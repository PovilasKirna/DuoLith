using System.Text.Json.Serialization;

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

/// <param name="Id">"raides-1", or "raides-r" for the review. It stays the same in every version.</param>
internal sealed record Lesson(
    string Id, string Name, LessonKind Kind, IReadOnlyList<string> ItemIds, string TopicId, int Level);

[JsonConverter(typeof(JsonStringEnumConverter<LessonKind>))]
internal enum LessonKind
{
    [JsonStringEnumMemberName("new")]
    New,

    [JsonStringEnumMemberName("review")]
    Review,
}

/// <summary>Everything needed to play a lesson without a connection, apart from the sound.</summary>
/// <param name="Items">The lines of the lesson, in order.</param>
/// <param name="WrongOptions">Words from outside the lesson, to offer as wrong answers.</param>
internal sealed record LessonContent(
    int Version, Lesson Lesson, IReadOnlyList<Item> Items, IReadOnlyList<Item> WrongOptions);

/// <summary>What the notes page of a topic shows.</summary>
/// <param name="Items">Every line of the topic's lessons, in order.</param>
internal sealed record TopicNotes(int Version, Topic Topic, IReadOnlyList<Item> Items);

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(Word), "word")]
[JsonDerivedType(typeof(Phrase), "phrase")]
[JsonDerivedType(typeof(Drill), "drill")]
internal abstract record Item(string Id, string Lt, string En);

internal sealed record Word(string Id, string Lt, string En) : Item(Id, Lt, En);

internal sealed record Phrase(
    string Id, string Lt, string En, IReadOnlyList<string> Alternatives, IReadOnlyList<string> Decoys) : Item(Id, Lt, En);

/// <param name="Lt">Holds the answer in square brackets: "Kava be cukr[aus]."</param>
internal sealed record Drill(
    string Id, string Lt, string En, IReadOnlyList<DrillOption> Options, string Tip) : Item(Id, Lt, En);

/// <param name="Name">The form it is, such as "genitive", or null for a letter.</param>
internal sealed record DrillOption(string Text, string? Name);
