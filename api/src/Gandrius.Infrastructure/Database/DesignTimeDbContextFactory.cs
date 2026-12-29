using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Gandrius.Infrastructure.Database;

/// <summary>Lets `dotnet ef migrations add` compare the model with the last migration, without a database.</summary>
internal sealed class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<GandriusDbContext>
{
    public GandriusDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<GandriusDbContext>();
        GandriusDbContext.Configure(options, connection: null);
        return new GandriusDbContext(options.Options);
    }
}
