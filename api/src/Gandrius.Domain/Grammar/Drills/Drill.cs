using System.Collections.Immutable;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>A finished drill: choose the ending that belongs in the brackets.</summary>
/// <param name="Text">The sentence, with the right ending in brackets: Šuo yra prie lov[os].</param>
/// <param name="Options">Three endings, one of them right.</param>
/// <param name="Tip">Why the answer is right.</param>
/// <param name="Aim">Null when it trains neither a case nor a time.</param>
public sealed record Drill(string Text, ImmutableArray<DrillOption> Options, string Tip, DrillAim? Aim);

/// <param name="Ending">What replaces the brackets.</param>
/// <param name="Name">What the form is called: genitive plural.</param>
public sealed record DrillOption(string Ending, string Name);
