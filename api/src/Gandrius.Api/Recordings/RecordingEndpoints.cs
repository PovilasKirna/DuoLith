using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Gandrius.Api.Hosting;
using Gandrius.Application.Recordings;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Recordings;

internal static class RecordingEndpoints
{
    public static void MapRecordings(this IEndpointRouteBuilder routes) =>
        routes.MapGet("/recordings", GetRecordingsAsync)
            .WithTags("Recordings")
            .WithName("GetRecordings")
            .WithSummary("The recording that each text plays now. The sound is at /recordings/{hash}.mp3.")
            .Produces(StatusCodes.Status304NotModified);

    /// <summary>The names of voices and ways, as in "words-before".</summary>
    public static void AddRecordingNames(this JsonSerializerOptions options)
    {
        options.Converters.Add(new JsonStringEnumConverter<Voice>(JsonNamingPolicy.KebabCaseLower, allowIntegerValues: false));
        options.Converters.Add(new JsonStringEnumConverter<RecordingWay>(JsonNamingPolicy.KebabCaseLower, allowIntegerValues: false));
        options.Converters.Add(new JsonStringEnumConverter<RecordingProblem>(JsonNamingPolicy.KebabCaseLower, allowIntegerValues: false));
    }

    private static async Task<Results<Ok<IReadOnlyList<Recording>>, StatusCodeHttpResult>> GetRecordingsAsync(
        HttpContext context, IRecordingStore recordings, CancellationToken cancellationToken)
    {
        var spoken = await recordings.ListSpokenAsync(cancellationToken);
        var hashes = string.Join('\n', spoken.Select(recording => $"{recording.Text} {recording.Hash}"));
        var version = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(hashes)))[..16];
        return context.IsAlreadyThere(version) ? TypedResults.StatusCode(StatusCodes.Status304NotModified) : TypedResults.Ok(spoken);
    }
}
