namespace Gandrius.Application.Course;

/// <summary>What's different between two plans of a topic, field by field.</summary>
public static class TopicDifference
{
    /// <param name="nameOf">The name of a topic, for the one that it comes after.</param>
    public static IReadOnlyList<FieldChange> Between(TopicPlan before, TopicPlan after, Func<string, string> nameOf)
    {
        return
        [
            .. Changed(LineField.Name, plan => plan.Name),
            .. Changed(LineField.English, plan => plan.Translation),
            .. Changed(LineField.Grammar, plan => plan.Grammar),
            .. Changed(LineField.Place, plan => $"Level {plan.Level}, {(plan.After is { } id ? $"after {nameOf(id)}" : "the first one")}"),
            .. Changed(LineField.Lessons, plan => $"{plan.Lessons}"),
        ];

        IEnumerable<FieldChange> Changed(LineField field, Func<TopicPlan, string> read)
        {
            var (was, now) = (TextOrNull(read(before)), TextOrNull(read(after)));
            return was == now ? [] : [new FieldChange(field, was, now)];
        }
    }

    private static string? TextOrNull(string text) => text.Length > 0 ? text : null;
}
