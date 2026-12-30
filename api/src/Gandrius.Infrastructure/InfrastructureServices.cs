using Gandrius.Application.Accounts;
using Gandrius.Application.Course;
using Gandrius.Application.Progress;
using Gandrius.Infrastructure.Accounts;
using Gandrius.Infrastructure.Course;
using Gandrius.Infrastructure.Database;
using Gandrius.Infrastructure.Grammar;
using Gandrius.Infrastructure.Progress;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Infrastructure;

public static class InfrastructureServices
{
    /// <summary>
    /// The database address is read when it's first needed, so the API can start without one. DATABASE_URL can lead
    /// through a connection pooler. DATABASE_URL_UNPOOLED, when set, leads straight to the database.
    /// </summary>
    /// <param name="direct">Go round the pooler, for commands that change the whole database.</param>
    /// <param name="keyCertificate">Encrypts the keys that protect the cookies. Empty on a developer's computer.</param>
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services, bool direct = false, string? keyCertificate = null)
    {
        // The container keeps no files, so these keys would be lost with it, and every guest's cookie with them.
        var keys = services.AddDataProtection().SetApplicationName("Gandrius").PersistKeysToDbContext<GandriusDbContext>();
        if (!string.IsNullOrEmpty(keyCertificate))
        {
            keys.ProtectKeysWithCertificate(CookieKeys.ReadCertificate(keyCertificate));
        }

        services.AddIdentityCore<Account>(options => AccountTables.Configure(options.Stores))
            .AddEntityFrameworkStores<GandriusDbContext>();
        return services.AddStores(direct);
    }

    private static IServiceCollection AddStores(this IServiceCollection services, bool direct) => services
        .AddDbContext<GandriusDbContext>((provider, options) =>
            GandriusDbContext.Configure(options, ConnectionFrom(provider.GetRequiredService<IConfiguration>(), direct)))
        .AddScoped(provider => new DatabaseMigrator(provider.GetRequiredService<GandriusDbContext>()))
        .AddScoped(provider => new CookieKeys(provider.GetRequiredService<GandriusDbContext>()))
        .AddScoped(provider => new DeploymentTurn(provider.GetRequiredService<GandriusDbContext>()))
        .AddScoped<ICourseDraftStore, CourseDraftStore>()
        .AddScoped<IReleaseStore, ReleaseStore>()
        .AddSingleton<ReleaseCache>()
        .AddScoped<ILearnerStore, LearnerStore>()
        .AddScoped<IAccountStore, AccountStore>()
        .AddScoped<IGuestJoiner, GuestJoiner>()
        .AddSingleton<LithuanianDictionary>()
        .AddSingleton<ICourseGrammar, GrammarRulesAdapter>();

    private static string ConnectionFrom(IConfiguration configuration, bool direct)
    {
        var url = (direct ? configuration["DATABASE_URL_UNPOOLED"] : null) ?? configuration["DATABASE_URL"]
            ?? throw new InvalidOperationException("The environment variable DATABASE_URL isn't set.");
        return DatabaseUrl.ToConnectionString(url);
    }
}
