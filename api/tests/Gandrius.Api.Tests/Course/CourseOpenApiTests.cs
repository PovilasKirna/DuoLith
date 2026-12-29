using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Gandrius.Api.Tests.Course;

/// <summary>What the web client's generated types depend on.</summary>
public sealed class CourseOpenApiTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    [Theory]
    [InlineData("ItemWord", "word")]
    [InlineData("ItemPhrase", "phrase")]
    [InlineData("ItemDrill", "drill")]
    public async Task EverySortOfItemHasItsKind(string schema, string kind)
    {
        var item = (await ReadSchemasAsync()).GetProperty(schema);

        Assert.Contains("kind", item.GetProperty("required").EnumerateArray().Select(name => name.GetString()));
        Assert.Equal(kind, item.GetProperty("properties").GetProperty("kind").GetProperty("enum").EnumerateArray().Single().GetString());
    }

    [Fact]
    public async Task ANumberIsOnlyANumber() =>
        Assert.Equal(
            "integer",
            (await ReadSchemasAsync()).GetProperty("Level").GetProperty("properties").GetProperty("number").GetProperty("type").GetString());

    private async Task<JsonElement> ReadSchemasAsync()
    {
        using var client = factory.CreateClient();
        return (await client.GetFromJsonAsync<JsonElement>("/api/openapi/v1.json")).GetProperty("components").GetProperty("schemas");
    }
}
