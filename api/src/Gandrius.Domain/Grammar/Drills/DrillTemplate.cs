namespace Gandrius.Domain.Grammar.Drills;

/// <summary>A drill as a course author writes it. The rules work out the endings.</summary>
/// <param name="Id">Never changes. It also decides where the answer stands among the options.</param>
/// <param name="Frame">
/// A sentence with one gap that names a word and a form:
/// <c>Šuo yra prie {lova:gen}.</c>, <c>Aš {eiti:prs.1sg} namo.</c> or <c>{geras@draugas:nom} draugas</c>, where the
/// adjective agrees with the noun after the <c>@</c>. A <c>^</c> at the start of the gap makes the answer start with
/// a capital.
/// </param>
/// <param name="Rule">The name of a rule in <see cref="Rules.RuleBook"/>.</param>
/// <param name="Avoid">Cases that would also be right in this sentence, so they can't be offered as wrong answers.</param>
public sealed record DrillTemplate(string Id, string Frame, string Rule, IReadOnlyCollection<GrammaticalCase> Avoid);
