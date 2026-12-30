using Gandrius.Infrastructure.Accounts;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Infrastructure.Database;

/// <summary>Lets `dotnet ef migrations add` compare the model with the last migration, without a database.</summary>
internal sealed class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<GandriusDbContext>
{
    public GandriusDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<GandriusDbContext>();
        GandriusDbContext.Configure(options, connection: null);

        // Identity looks here for the version of its tables, and otherwise takes the oldest.
        options.UseApplicationServiceProvider(new ServiceCollection()
            .Configure<IdentityOptions>(identity => AccountTables.Configure(identity.Stores))
            .BuildServiceProvider());
        return new GandriusDbContext(options.Options);
    }
}
