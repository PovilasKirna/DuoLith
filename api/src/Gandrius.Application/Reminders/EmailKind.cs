namespace Gandrius.Application.Reminders;

/// <summary>The emails that people switch on. Saved by these names.</summary>
public enum EmailKind
{
    StreakReminder,
    WeeklySummary,
    BeenAway,
}

/// <summary>What the kinds are called in the links that switch them off. Old emails have these, so they stay.</summary>
public static class EmailKindName
{
    public const string All = "all";

    private static readonly Dictionary<string, EmailKind> Kinds = new()
    {
        ["streak"] = EmailKind.StreakReminder,
        ["week"] = EmailKind.WeeklySummary,
        ["away"] = EmailKind.BeenAway,
    };

    public static string Of(EmailKind kind) => Kinds.Single(each => each.Value == kind).Key;

    /// <param name="kinds">All three for "all".</param>
    public static bool TryRead(string name, out IReadOnlyCollection<EmailKind> kinds)
    {
        kinds = name == All ? Kinds.Values : Kinds.TryGetValue(name, out var kind) ? [kind] : [];
        return kinds.Count > 0;
    }
}
