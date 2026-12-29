using Microsoft.AspNetCore.OpenApi;

namespace Gandrius.Api.Course;

internal static class CourseSchemas
{
    /// <summary>
    /// Says that every item has its "kind". The generated description leaves that out, and then the web client's types
    /// can't tell a word from a drill.
    /// </summary>
    public static OpenApiOptions RequireItemKind(this OpenApiOptions options) =>
        options.AddSchemaTransformer((schema, context, _) =>
        {
            if (context.JsonTypeInfo.Type.IsAssignableTo(typeof(Item))
                && schema.Properties?.ContainsKey("kind") == true)
            {
                schema.Required = new HashSet<string>(schema.Required ?? new HashSet<string>()) { "kind" };
            }

            return Task.CompletedTask;
        });
}
