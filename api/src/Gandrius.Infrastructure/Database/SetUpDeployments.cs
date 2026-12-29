using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Database;

/// <summary>Remembers which deployments the database was set up for.</summary>
public sealed class SetUpDeployments
{
    private readonly GandriusDbContext _database;
    private readonly TimeProvider _clock;

    internal SetUpDeployments(GandriusDbContext database, TimeProvider clock) => (_database, _clock) = (database, clock);

    public Task<bool> ContainsAsync(string deployment, CancellationToken cancellationToken) =>
        _database.SetUpDeployments.AnyAsync(known => known.Id == deployment, cancellationToken);

    public Task AddAsync(string deployment, CancellationToken cancellationToken) =>
        _database.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO course.set_up_deployments (id, finished_at) VALUES ({deployment}, {_clock.GetUtcNow()})
            ON CONFLICT DO NOTHING
            """,
            cancellationToken);
}
