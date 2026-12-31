using Gandrius.Domain.Grammar;

namespace Gandrius.Domain.Course;

/// <param name="Forms">One for a noun, and one for each gender of an adjective, its own first.</param>
/// <param name="Uses">The sentences and drills that say it, in any form, in the order of the course.</param>
public sealed record WordDetails(IReadOnlyList<WordForms> Forms, IReadOnlyList<WordUse> Uses);

/// <param name="Form">As the line says it, in small letters: "senos" for senas.</param>
public sealed record WordUse(string LineId, string Form);

/// <summary>A word in every case, in one gender.</summary>
/// <param name="One">Null for a word that's taught in the plural, such as Kalėdos.</param>
/// <param name="Many">Null for a name, such as Lietuva.</param>
public sealed record WordForms(Gender Gender, CaseForms? One, CaseForms? Many);
