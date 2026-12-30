namespace Gandrius.Tests.Support;

/// <summary>
/// A test that needs Postgres. Without TEST_DATABASE_URL it's skipped on a developer's machine and fails on CI.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
internal sealed class PostgresFactAttribute : FactAttribute
{
    internal const string WhySkipped = "Set TEST_DATABASE_URL to run the tests that need Postgres.";

    public PostgresFactAttribute() => Skip = IsSkipped ? WhySkipped : null;

    internal static bool IsSkipped => !TestDatabase.IsAvailable && !TestDatabase.IsRequired;
}

/// <summary>The same for a test with several cases.</summary>
[AttributeUsage(AttributeTargets.Method)]
internal sealed class PostgresTheoryAttribute : TheoryAttribute
{
    public PostgresTheoryAttribute() => Skip = PostgresFactAttribute.IsSkipped ? PostgresFactAttribute.WhySkipped : null;
}
