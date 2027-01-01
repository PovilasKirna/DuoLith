using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;
using Gandrius.Api.Admin;
using Gandrius.Api.Course;
using Gandrius.Api.Recordings;

namespace Gandrius.Api;

internal static class StrictJson
{
    /// <summary>How requests are read, from the website and from Claude.</summary>
    public static void ReadStrictly(this JsonSerializerOptions options)
    {
        // Numbers are only numbers. By default they can also be sent as text, and the generated client would allow for that.
        options.NumberHandling = JsonNumberHandling.Strict;

        // A request that leaves something out is refused. By default the missing part would be false, 0 or null.
        options.RespectRequiredConstructorParameters = true;
        options.RespectNullableAnnotations = true;

        // The fields of an object have no order. By default the kind of an event would have to come first.
        options.AllowOutOfOrderMetadataProperties = true;
        options.RefuseMissingKind();
        options.AddAdminNames();
        options.AddRecordingNames();
        options.AddCourseNames();
    }

    /// <summary>
    /// Makes an object without its kind a mistake in the request. By default the reader tries to make the abstract type,
    /// and that's an unexpected error.
    /// </summary>
    private static void RefuseMissingKind(this JsonSerializerOptions options) =>
        options.TypeInfoResolver = options.TypeInfoResolver?.WithAddedModifier(type =>
        {
            if (type is { Type.IsAbstract: true, PolymorphismOptions: { } polymorphism })
            {
                type.CreateObject = () =>
                    throw new JsonException($"\"{polymorphism.TypeDiscriminatorPropertyName}\" is missing.");
            }
        });
}
