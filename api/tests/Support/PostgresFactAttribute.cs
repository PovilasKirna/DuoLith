namespace Gandrius.Tests.Support;

/// <summary>
/// A test that needs Postgres. Without TEST_DATABASE_URL it's skipped on a developer's machine and fails on CI.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
internal sealed class PostgresFactAttribute : FactAttribute
{
    public PostgresFactAttribute()
    {
        if (!TestDatabase.IsAvailable && !TestDatabase.IsRequired)
        {
            Skip = "Set TEST_DATABASE_URL to run the tests that need Postgres.";
        }
    }
}
