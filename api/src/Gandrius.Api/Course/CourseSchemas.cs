using Microsoft.AspNetCore.OpenApi;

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
}
