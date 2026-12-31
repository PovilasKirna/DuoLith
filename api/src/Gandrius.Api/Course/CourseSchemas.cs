using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace Gandrius.Api.Course;

internal static class CourseSchemas
{
    /// <summary>
    /// Says that "kind" is always there. The generated description leaves that out for types that come in several kinds,
    /// and then the web client's types can't tell a word from a drill.
    /// </summary>
    public static OpenApiOptions RequireKind(this OpenApiOptions options) =>
        options.AddSchemaTransformer((schema, _, _) =>
        {
            if (schema.Properties?.ContainsKey("kind") == true)
            {
                schema.Required = new HashSet<string>(schema.Required ?? new HashSet<string>()) { "kind" };
            }

            return Task.CompletedTask;
        });

    /// <summary>
    /// Takes null out of the values of an enum that some answers leave empty. The generated description says it there and
    /// again at the property, which allows only one of the two to be true, so an empty one would be against it.
    /// </summary>
    public static OpenApiOptions SayNullOnce(this OpenApiOptions options) =>
        options.AddDocumentTransformer((document, _, _) =>
        {
            foreach (var schema in document.Components?.Schemas?.Values.OfType<OpenApiSchema>() ?? [])
            {
                schema.Enum = schema.Enum?.Where(value => value is not null && !value.IsJsonNullSentinel()).ToList();
            }

            return Task.CompletedTask;
        });
}
