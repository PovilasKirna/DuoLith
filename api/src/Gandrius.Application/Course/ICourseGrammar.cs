using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar.Drills;

namespace Gandrius.Application.Course;

/// <summary>What checking the course needs from the grammar rules and the dictionary.</summary>
public interface ICourseGrammar
{
    /// <summary>What a framed drill can teach.</summary>
    IReadOnlyList<DrillRule> Rules { get; }

    /// <summary>Works out the answer, the wrong options and the tip of a drill, or says what's wrong with it.</summary>
    /// <param name="lineId">Decides the order of the options, so that it stays the same in every release.</param>
    DrillExpansion Expand(string lineId, FramedDrill drill, CourseLexicon lexicon);

    /// <summary>Works out what stands in a table, or says why there's no such table.</summary>
    TableExpansion Fill(Table table, CourseLexicon lexicon);

    /// <summary>The case or time that a drill written by hand trains, from what its answer is called. Null for anything else.</summary>
    DrillForm? FormNamed(string name);

    /// <summary>Every form of a noun or an adjective. Empty for any other word.</summary>
    /// <param name="text">Can have a word in front that stays the same: "oro uostas", "oro uoste".</param>
    IReadOnlyList<WordForms> FormsOf(string text, CourseLexicon lexicon);

    /// <summary>Whether the dictionary has this word, in any form. Capitals don't matter.</summary>
    bool IsWord(string word);

    /// <summary>Words that the dictionary has, and that differ from this one only in the marks on the letters.</summary>
    IEnumerable<string> SimilarTo(string word);

    /// <summary>The dictionary's entries that this can be a form of. Forms of one word share an entry.</summary>
    IEnumerable<string> EntriesOf(string word);
}

/// <param name="Name">What <see cref="FramedDrill.Rule"/> says.</param>
/// <param name="Reason">Why the word has this form, in English.</param>
/// <param name="Forms">The first part of the codes in a gap that go with it, such as <c>gen</c> or <c>fut</c>.</param>
public sealed record DrillRule(string Name, string Reason, IReadOnlyList<string> Forms);

/// <param name="Drill">Null when there are problems.</param>
public sealed record DrillExpansion(WrittenDrill? Drill, DrillAim? Aim, IReadOnlyList<string> Problems)
{
    public static DrillExpansion Done(WrittenDrill drill, DrillAim? aim) => new(drill, aim, []);

    public static DrillExpansion Refused(params IReadOnlyList<string> problems) => new(null, null, problems);
}

/// <param name="Table">Null when there are problems.</param>
public sealed record TableExpansion(FilledTable? Table, IReadOnlyList<string> Problems)
{
    public static TableExpansion Done(FilledTable table) => new(table, []);

    public static TableExpansion Refused(string problem) => new(null, [problem]);
}
