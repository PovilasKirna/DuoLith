namespace Gandrius.Domain.Grammar.Drills;

/// <summary>Finds where a word's stem stops and the endings on offer begin.</summary>
internal static class SharedStem
{
    /// <summary>How many letters all the forms start with, always leaving at least one letter for the ending.</summary>
    /// <returns>Zero if only one letter is shared. That's no stem, so the options show whole words.</returns>
    public static int Length(IReadOnlyList<string> forms)
    {
        int longest = forms.Min(form => form.Length) - 1;
        int shared = 0;
        while (shared < longest && forms.All(form => form[shared] == forms[0][shared]))
        {
            shared++;
        }

        return shared < 2 ? 0 : shared;
    }
}
