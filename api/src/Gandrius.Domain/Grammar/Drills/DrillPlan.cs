namespace Gandrius.Domain.Grammar.Drills;

/// <summary>The answer to a drill and its tempting mistakes, before the words are cut into stem and ending.</summary>
/// <param name="Mistakes">The most tempting first. Repeated and missing forms are dropped later.</param>
internal sealed record DrillPlan(NamedForm Answer, IEnumerable<NamedForm> Mistakes, string Tip);

/// <param name="Word">Null if the word doesn't have this form.</param>
/// <param name="Name">What the form is called: genitive plural.</param>
internal sealed record NamedForm(string? Word, string Name);
