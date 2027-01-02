using System.Security.Cryptography;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;

namespace Gandrius.Application.Course;

/// <summary>The form in which course content is stored. Changing it makes stored releases unreadable.</summary>
public static class CourseJson
{
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        // Postgres puts the keys of a jsonb value in an order of its own.
        AllowOutOfOrderMetadataProperties = true,
        // Escaping would make every Lithuanian letter three times as long. This text is never put in a web page.
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false) },
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
        TypeInfoResolver = new DefaultJsonTypeInfoResolver { Modifiers = { NameKinds, ReadLaterKinds, LeaveOutComputed, LeaveOutEmptyPractice, LeaveOutMissingDetails } },
    };

    public static string Write<T>(T value) => JsonSerializer.Serialize(value, Options);

    public static T Read<T>(string json) => JsonSerializer.Deserialize<T>(json, Options)!;

    public static string HashOf(ReleasedCourse course) =>
        Convert.ToHexStringLower(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(course, Options)));

    private static void NameKinds(JsonTypeInfo type)
    {
        if (type.Type == typeof(LineContent))
        {
            type.PolymorphismOptions = new JsonPolymorphismOptions
            {
                TypeDiscriminatorPropertyName = "kind",
                IgnoreUnrecognizedTypeDiscriminators = true,
                DerivedTypes =
                {
                    new JsonDerivedType(typeof(Word), "word"),
                    new JsonDerivedType(typeof(Phrase), "phrase"),
                    new JsonDerivedType(typeof(WrittenDrill), "drill"),
                    new JsonDerivedType(typeof(FramedDrill), "frame"),
                    new JsonDerivedType(typeof(Table), "table"),
                    new JsonDerivedType(typeof(FilledTable), "filledTable"),
                    new JsonDerivedType(typeof(Pair), "pair"),
                    new JsonDerivedType(typeof(FinishedPair), "finishedPair"),
                    new JsonDerivedType(typeof(Number), "number"),
                    new JsonDerivedType(typeof(FinishedNumber), "finishedNumber"),
                    new JsonDerivedType(typeof(Talk), "talk"),
                },
            };
        }
        else if (type.Type == typeof(TalkQuestion))
        {
            type.PolymorphismOptions = new JsonPolymorphismOptions
            {
                TypeDiscriminatorPropertyName = "kind",
                DerivedTypes =
                {
                    new JsonDerivedType(typeof(MeaningQuestion), "meaning"),
                    new JsonDerivedType(typeof(ReplyQuestion), "reply"),
                },
            };
        }
    }

    /// <summary>
    /// The course is released while the version before still answers, so that one can meet a kind it doesn't know. It reads
    /// such a line as a <see cref="LaterLine"/>, but can't write one: that would lose what's in it.
    /// </summary>
    private static void ReadLaterKinds(JsonTypeInfo type)
    {
        if (type.Type == typeof(LineContent))
        {
            type.CreateObject = () => new LaterLine();
        }
    }

    private static void LeaveOutComputed(JsonTypeInfo type)
    {
        var computed = type.Kind is not JsonTypeInfoKind.Object ? null
            : type.Type.IsAssignableTo(typeof(LineContent)) ? "lithuanian"
            : type.Type == typeof(ReleasedCourse) ? "isWhole"
            : type.Type == typeof(CaseForms) ? "all"
            : null;
        if (computed is not null)
        {
            type.Properties.Remove(type.Properties.Single(property => property.Name == computed));
        }
    }

    /// <summary>
    /// Only words have a page, only words and drills have syllables, and only drills, tables and pairs an aim. A release from
    /// before is written as it was.
    /// </summary>
    private static void LeaveOutMissingDetails(JsonTypeInfo type)
    {
        var details = type.Type == typeof(ReleasedLine) ? type.Properties.Where(property => property.Name is "word" or "aim")
            : type.Type == typeof(Word) || type.Type == typeof(WrittenDrill) || type.Type == typeof(FramedDrill) ? type.Properties.Where(property => property.Name == "syllables")
            : [];
        foreach (var property in details)
        {
            property.ShouldSerialize = (_, value) => value is not null;
        }
    }

    /// <summary>A course without Practice sentences is written as it was before they existed, so its hash is the same.</summary>
    private static void LeaveOutEmptyPractice(JsonTypeInfo type)
    {
        if (type.Type == typeof(ReleasedTopic))
        {
            type.Properties.Single(property => property.Name == "practice").ShouldSerialize =
                (_, practice) => practice is IReadOnlyList<IReadOnlyList<string>> lists && lists.Any(list => list.Count > 0);
        }
    }
}
