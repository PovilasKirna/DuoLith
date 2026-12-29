using Gandrius.Infrastructure.Database;
using Npgsql;

namespace Gandrius.Infrastructure.Tests.Database;

public sealed class DatabaseUrlTests
{
    [Fact]
    public void ReadsAnAddressFromAHostedDatabase()
    {
        var settings = Read("postgresql://owner:secret@ep-one-pooler.example.com/course?sslmode=require&channel_binding=require");

        Assert.Equal("ep-one-pooler.example.com", settings.Host);
        Assert.Equal(5432, settings.Port);
        Assert.Equal("course", settings.Database);
        Assert.Equal(("owner", "secret"), (settings.Username, settings.Password));
        Assert.Equal(SslMode.Require, settings.SslMode);
        Assert.Equal(ChannelBinding.Require, settings.ChannelBinding);
    }

    [Fact]
    public void ReadsAPortAndTheShortScheme()
    {
        var settings = Read("postgres://owner@localhost:54321/course");

        Assert.Equal(54321, settings.Port);
        Assert.Null(settings.Password);
    }

    [Theory]
    [InlineData("p%40ss%2Fw%3Ard%25%3F%23", "p@ss/w:rd%?#")]
    [InlineData("a:b", "a:b")]
    [InlineData("semi;colon='1'", "semi;colon='1'")]
    [InlineData("plus+stays", "plus+stays")]
    public void DecodesPasswords(string written, string expected) =>
        Assert.Equal(expected, Read($"postgresql://owner:{written}@localhost/course").Password);

    [Theory]
    [InlineData("verify-full", SslMode.VerifyFull)]
    [InlineData("disable", SslMode.Disable)]
    public void ReadsEverySslMode(string written, SslMode expected) =>
        Assert.Equal(expected, Read($"postgresql://owner@localhost/course?sslmode={written}").SslMode);

    [Fact]
    public void IgnoresSettingsForOtherDrivers() =>
        Assert.Equal("course", Read("postgresql://owner@localhost/course?pgbouncer=true&connect_timeout=9").Database);

    [Theory]
    [InlineData("Host=localhost;Password=secret")]
    [InlineData("https://owner:secret@localhost/course")]
    [InlineData("postgresql://owner:sec/ret@localhost/course")]
    [InlineData("postgresql://owner:secret@localhost/course?sslmode=secret")]
    [InlineData("postgresql://owner:secret@localhost/course?channel_binding=secret")]
    public void NeverRepeatsAnAddressItCannotRead(string url)
    {
        var error = Assert.Throws<FormatException>(() => DatabaseUrl.ToConnectionString(url));

        Assert.DoesNotContain("sec", error.ToString(), StringComparison.Ordinal);
    }

    private static NpgsqlConnectionStringBuilder Read(string url) => new(DatabaseUrl.ToConnectionString(url));
}
