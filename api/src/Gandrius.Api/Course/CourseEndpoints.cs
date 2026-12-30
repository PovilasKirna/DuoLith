using Gandrius.Application.Course;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Net.Http.Headers;

namespace Gandrius.Api.Course;

internal static class CourseEndpoints
{
    // s-maxage lets the host's CDN keep it as well as the browser.
    private const string Forever = "public, max-age=31536000, s-maxage=31536000, immutable";
    private const string AskEveryTime = "public, no-cache";

    // Only for Vercel's CDN. The container stops half a minute after the last request and needs about three seconds to
    // answer again. So the CDN sends the copy it has, and asks for a new one afterwards when that is over a minute old.
    // The first visitor after a release can still get the version before it, which the API keeps serving.
    private const string CdnHeader = "Vercel-CDN-Cache-Control";
    private const string NowAndRefreshLater = "max-age=60, stale-while-revalidate=31536000";

    // A new build may put the same content in another shape, so it must not confirm what an older one sent.
    private static readonly string Build = typeof(CourseEndpoints).Module.ModuleVersionId.ToString("N");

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
    }

    private static async Task<Results<Ok<CourseOverview>, StatusCodeHttpResult, NotFound>> GetCourseAsync(
        HttpContext context, IReleaseStore releases, CancellationToken cancellationToken)
    {
        if (await releases.FindLiveAsync(cancellationToken) is not { } live)
        {
            return TypedResults.NotFound();
        }

        var tag = new EntityTagHeaderValue($"\"{live.Number}-{live.ContentHash[..16]}-{Build[..8]}\"");
        var headers = context.Response.GetTypedHeaders();
        headers.ETag = tag;
        context.Response.Headers.CacheControl = AskEveryTime;
        if (context.Request.GetTypedHeaders().IfNoneMatch.Any(known => known.Compare(tag, useStrongComparison: false)))
        {
            return TypedResults.StatusCode(StatusCodes.Status304NotModified);
        }

        var release = await releases.FindAsync(live.Number, cancellationToken)
            ?? throw new InvalidOperationException($"Release {live.Number} is live but missing");
        context.Response.Headers[CdnHeader] = NowAndRefreshLater;
        return TypedResults.Ok(release.ToOverview());
    }

    private static async Task<Results<Ok<CourseItems>, NotFound>> GetItemsAsync(
        int version, HttpResponse response, IReleaseStore releases, CancellationToken cancellationToken)
    {
        if (await releases.FindAsync(version, cancellationToken) is not { } release)
        {
            return TypedResults.NotFound();
        }

        response.Headers.CacheControl = Forever;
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

        response.Headers.CacheControl = Forever;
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

        response.Headers.CacheControl = Forever;
        return TypedResults.Ok(release.ToTopicNotes(topic));
    }
}
