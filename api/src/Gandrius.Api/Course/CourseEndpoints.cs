using System.Net.Mime;
using System.Text.Json;
using System.Text.Json.Serialization;
using Gandrius.Api.Hosting;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Microsoft.AspNetCore.Http.HttpResults;
using DrillForm = Gandrius.Domain.Grammar.Drills.DrillForm;

namespace Gandrius.Api.Course;

internal static class CourseEndpoints
{
    // s-maxage lets the host's CDN keep it as well as the browser.
    private const string Forever = "public, max-age=31536000, s-maxage=31536000, immutable";

    /// <summary>The course for learners: anyone can read it, and nothing here can change it.</summary>
    public static void MapCourse(this IEndpointRouteBuilder routes)
    {
        var course = routes.MapGroup("/course").WithTags("Course");
        course.MapGet("/", GetCourseAsync)
            .WithName("GetCourse")
            .WithSummary("The live version of the course: levels, topics and lessons, without the lines.")
            .Produces(StatusCodes.Status304NotModified);
        course.MapGet("/{version:int}/items", GetItemsAsync)
            .WithName("GetItems")
            .WithSummary("Every line of the course, each once.");
        course.MapGet("/{version:int}/lessons/{lessonId}", GetLessonAsync)
            .WithName("GetLesson")
            .WithSummary("One lesson with all its lines, ready to play without a connection.");
        course.MapGet("/{version:int}/topics/{topicId}", GetTopicAsync)
            .WithName("GetTopic")
            .WithSummary("One topic with its grammar and every line it teaches.");
        course.MapGet("/{version:int}/words/{wordId}", GetWordAsync)
            .WithName("GetWord")
            .WithSummary("The forms of a word, and which lines say it.");
        course.MapGet("/releases", GetReleasesAsync)
            .WithName("GetCourseReleases")
            .WithSummary("Which versions there are, and which one is live. For the copy in git.");
        course.MapGet("/releases/{version:int}/source", GetSourceAsync)
            .WithName("GetCourseSource")
            .WithSummary("What a version was made from: the lines as they're written, and the dictionary. For the copy in git.")
            // Without saying more about it: it's the form that sources are stored in, and only the copy reads it.
            .Produces<JsonElement>();
    }

    /// <summary>The names of the cases and times that drills train, as in "genitive".</summary>
    public static void AddCourseNames(this JsonSerializerOptions options) =>
        options.Converters.Add(new JsonStringEnumConverter<DrillForm>(JsonNamingPolicy.KebabCaseLower, allowIntegerValues: false));

    private static async Task<Results<Ok<CourseOverview>, StatusCodeHttpResult, NotFound>> GetCourseAsync(
        HttpContext context, IReleaseStore releases, CancellationToken cancellationToken)
    {
        if (await releases.FindLiveAsync(cancellationToken) is not { } live)
        {
            return TypedResults.NotFound();
        }

        if (context.IsAlreadyThere($"{live.Number}-{live.ContentHash[..16]}"))
        {
            return TypedResults.StatusCode(StatusCodes.Status304NotModified);
        }

        var release = await releases.FindAsync(live.Number, cancellationToken)
            ?? throw new InvalidOperationException($"Release {live.Number} is live but missing");
        return TypedResults.Ok(release.ToOverview());
    }

    private static async Task<Results<Ok<CourseItems>, NotFound>> GetItemsAsync(
        int version, HttpResponse response, IReleaseStore releases, CancellationToken cancellationToken)
    {
        if (await releases.FindAsync(version, cancellationToken) is not { } release)
        {
            return TypedResults.NotFound();
        }

        response.Headers.CacheControl = CacheFor(release);
        return TypedResults.Ok(release.ToItems());
    }

    private static async Task<Results<Ok<LessonContent>, NotFound>> GetLessonAsync(
        int version, string lessonId, HttpResponse response, IReleaseStore releases, CancellationToken cancellationToken)
    {
        var release = await releases.FindAsync(version, cancellationToken);
        if (release?.Course.FindLesson(lessonId) is not { } lesson)
        {
            return TypedResults.NotFound();
        }

        response.Headers.CacheControl = CacheFor(release);
        return TypedResults.Ok(release.ToLessonContent(lesson));
    }

    private static async Task<Results<Ok<TopicNotes>, NotFound>> GetTopicAsync(
        int version, string topicId, HttpResponse response, IReleaseStore releases, CancellationToken cancellationToken)
    {
        var release = await releases.FindAsync(version, cancellationToken);
        if (release?.Course.FindTopic(topicId) is not { } topic)
        {
            return TypedResults.NotFound();
        }

        response.Headers.CacheControl = CacheFor(release);
        return TypedResults.Ok(release.ToTopicNotes(topic));
    }

    private static async Task<Results<Ok<WordNotes>, NotFound>> GetWordAsync(
        int version, string wordId, HttpResponse response, IReleaseStore releases, CancellationToken cancellationToken)
    {
        var release = await releases.FindAsync(version, cancellationToken);
        if (release?.Course.FindLine(wordId) is not { Content: Domain.Course.Word } word)
        {
            return TypedResults.NotFound();
        }

        response.Headers.CacheControl = CacheFor(release);
        return TypedResults.Ok(release.ToWordNotes(word));
    }

    private static async Task<CourseReleases> GetReleasesAsync(
        HttpResponse response, IReleaseStore releases, CancellationToken cancellationToken)
    {
        response.Headers.CacheControl = "no-store";
        return new CourseReleases(
            await releases.ListSourcesAsync(cancellationToken),
            (await releases.FindLiveAsync(cancellationToken))?.Number,
            await releases.FindLastFromGitAsync(cancellationToken));
    }

    private static async Task<Results<ContentHttpResult, NotFound>> GetSourceAsync(
        int version, HttpResponse response, IReleaseStore releases, CancellationToken cancellationToken)
    {
        if (await releases.FindSourceTextAsync(version, cancellationToken) is not { } source)
        {
            return TypedResults.NotFound();
        }

        response.Headers.CacheControl = Forever;
        return TypedResults.Text(source, MediaTypeNames.Application.Json);
    }

    // The next version sends more at the same address, so nobody may keep what this one leaves out.
    private static string CacheFor(Release release) => release.Course.IsWhole ? Forever : "no-store";
}
