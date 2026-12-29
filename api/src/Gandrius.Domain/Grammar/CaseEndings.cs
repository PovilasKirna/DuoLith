namespace Gandrius.Domain.Grammar;

/// <summary>
/// One column of a declension table: seven endings, waiting for a stem. A <c>~</c> means that the ending softens the
/// stem in front of it, so <c>~o</c> on med- gives medžio, while <c>į</c> gives medį.
/// </summary>
internal sealed class CaseEndings
{
    private const char SofteningMark = '~';

    private readonly string[] _endings;

    private CaseEndings(string[] endings) => _endings = endings;

    /// <summary>Reads endings in the order nominative, genitive, dative, accusative, instrumental, locative, vocative.</summary>
    public static CaseEndings Of(string endings) => new(endings.Split(' '));

    /// <summary>The same endings on a stem that is soft throughout: geras has -o, žalias has -io.</summary>
    public CaseEndings Softened() => new([.. _endings.Select(ending => SofteningMark + ending)]);

    public CaseForms On(string stem)
    {
        string soft = Spelling.Soften(stem);
        string[] forms = [.. _endings.Select(ending => ending is [SofteningMark, .. var rest] ? soft + rest : stem + ending)];
        return new CaseForms(forms[0], forms[1], forms[2], forms[3], forms[4], forms[5], forms[6]);
    }
}
