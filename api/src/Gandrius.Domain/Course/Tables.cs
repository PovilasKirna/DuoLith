using Gandrius.Domain.Grammar.Drills;

namespace Gandrius.Domain.Course;

/// <summary>A verb to put in a table, "gerti" now. The grammar rules fill it in.</summary>
/// <param name="Form">The code of a time, as in a <see cref="FramedDrill"/>: "prs".</param>
public sealed record Table(string Text, string Translation, string Form) : LineContent(Translation)
{
    public override IEnumerable<string> Lithuanian => [Text];
}

/// <summary>A verb in one time, for each person. Learners put some of its forms back.</summary>
/// <param name="Form">The time it is about.</param>
/// <param name="Forms">Of aš, tu, jis, mes and jūs, in this order.</param>
/// <param name="Decoys">Forms of the same verb that have no place in the table.</param>
public sealed record FilledTable(
    string Text,
    string Translation,
    DrillForm Form,
    IReadOnlyList<string> Forms,
    IReadOnlyList<string> Decoys) : LineContent(Translation)
{
    public override IEnumerable<string> Lithuanian => [Text, .. Forms];
}
