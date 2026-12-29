using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;

namespace Gandrius.Infrastructure.Database;

/// <summary>Lets one deployment at a time set up the database, so that none releases a course another one imported.</summary>
public sealed class DeploymentTurn
{
    // Any number will do, as long as nothing else in this database locks it.
    private const long DeploymentLock = 7_201_003;

    private readonly GandriusDbContext _database;

    internal DeploymentTurn(GandriusDbContext database) => _database = database;

    /// <summary>Waits for the others, then does the work, and again from the start when the connection drops.</summary>
    /// <remarks>A second connection holds the turn, because the steps need transactions of their own.</remarks>
    public async Task<T> RunAsync<T>(Func<Task<T>> work, CancellationToken cancellationToken)
    {
        await using var keeper = new GandriusDbContext(_database.GetService<DbContextOptions<GandriusDbContext>>());
        return await keeper.InLockedTransactionAsync(DeploymentLock, _ => work(), cancellationToken);
    }
}
