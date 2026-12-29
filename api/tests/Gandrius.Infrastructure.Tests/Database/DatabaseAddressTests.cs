using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Gandrius.Infrastructure.Tests.Database;

public sealed class DatabaseAddressTests
{
    private const string Pooled = "postgresql://owner@pooler/course";
    private const string Unpooled = "postgresql://owner@straight/course";

    [Theory]
    [InlineData(false, Pooled, Unpooled, "pooler")]
    [InlineData(true, Pooled, Unpooled, "straight")]
    [InlineData(true, Pooled, null, "pooler")]
    public void CommandsGoRoundThePoolerWhenTheyCan(bool direct, string pooled, string? unpooled, string expected) =>
        Assert.Equal(expected, HostFor(direct, pooled, unpooled));

    [Fact]
    public void SaysWhichVariableIsMissing()
    {
        var error = Assert.Throws<InvalidOperationException>(() => HostFor(direct: true, pooled: null, unpooled: null));

        Assert.Contains("DATABASE_URL", error.Message, StringComparison.Ordinal);
    }

    private static string? HostFor(bool direct, string? pooled, string? unpooled)
    {
        using var services = new ServiceCollection()
            .AddSingleton<IConfiguration>(new ConfigurationBuilder()
                .AddInMemoryCollection([new("DATABASE_URL", pooled), new("DATABASE_URL_UNPOOLED", unpooled)])
                .Build())
            .AddInfrastructure(direct)
            .BuildServiceProvider();
        using var scope = services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<GandriusDbContext>().Database;
        return new NpgsqlConnectionStringBuilder(database.GetConnectionString()).Host;
    }
}
