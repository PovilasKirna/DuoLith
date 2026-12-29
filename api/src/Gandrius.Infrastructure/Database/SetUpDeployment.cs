namespace Gandrius.Infrastructure.Database;

/// <summary>The database was set up for a deployment, so a restart of that deployment has nothing left to do.</summary>
internal sealed class SetUpDeployment(string id, DateTimeOffset finishedAt)
{
    public string Id { get; private set; } = id;

    public DateTimeOffset FinishedAt { get; private set; } = finishedAt;
}
