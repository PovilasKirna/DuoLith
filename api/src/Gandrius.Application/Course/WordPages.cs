using System.Text.RegularExpressions;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Application.Course;

/// <summary>Works out what the page of each word shows: its forms, and the lines that say it.</summary>
internal sealed partial class WordPages(ICourseGrammar grammar, CourseLexicon lexicon)
{
    public IReadOnlyList<ReleasedLine> AddTo(IReadOnlyList<ReleasedLine> lines)
    {
        var words = lines.Where(line => line.Content is Word)
            .ToDictionary(line => line.Id, line => grammar.FormsOf(((Word)line.Content).Text, lexicon));
        var texts = lines.Where(line => line.Content is Phrase or WrittenDrill or FinishedPair or FinishedNumber)
            .Select(line => (line.Id, Text: Spaced(line.Content.Lithuanian.First()))).ToList();

        // A page may miss a sentence, but it may not show one about something else: "miegu" is "I sleep" as well as a
        // form of miegas, and "gydytojai" can be a woman or several men.
        var others = lexicon.Verbs.SelectMany(verb => Verb.Conjugate(verb).Value?.AllForms ?? []).Select(Spaced);
        var shared = words.Values.SelectMany(forms => forms.SelectMany(All).Select(Spaced).Distinct())
            .CountBy(form => form).Where(count => count.Value > 1).Select(count => count.Key);
        var unsure = others.Concat(shared).ToHashSet();

        return
        [
            .. lines.Select(line => words.TryGetValue(line.Id, out var forms)
                ? line with { Word = new WordDetails(forms, [.. UsesOf(forms, line.Content.Lithuanian.First())]) }
                : line),
        ];

        IEnumerable<WordUse> UsesOf(IReadOnlyList<WordForms> forms, string word)
        {
            var sure = forms.SelectMany(each => AllButAdverbs(each, isAdjective: forms.Count > 1)).Append(word)
                .Select(Spaced).Where(form => !unsure.Contains(form)).ToHashSet();
            return
                from line in texts
                let form = sure.Where(form => line.Text.Contains(form, StringComparison.Ordinal))
                    .MinBy(form => line.Text.IndexOf(form, StringComparison.Ordinal))
                where form is not null
                select new WordUse(line.Id, form.Trim());
        }
    }

    /// <summary>"Ilgai" is a form of ilga, but nearly always it means "for a long time".</summary>
    private static IEnumerable<string> AllButAdverbs(WordForms forms, bool isAdjective) =>
        isAdjective && forms.Gender is Gender.Feminine ? All(forms).Where(form => form != forms.One?.Dative) : All(forms);

    private static IEnumerable<string> All(WordForms forms) =>
        new[] { forms.One, forms.Many }.OfType<CaseForms>().SelectMany(each => each.All);

    /// <summary>Only the words, in small letters, with a space around each: "oras" isn't in "noras".</summary>
    private static string Spaced(string text) => $" {string.Join(' ', LettersOnly().Matches(text.ToLowerInvariant()))} ";

    [GeneratedRegex(@"\p{L}+")]
    private static partial Regex LettersOnly();
}
