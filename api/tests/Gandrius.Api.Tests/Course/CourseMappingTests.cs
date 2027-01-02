using System.Text.Json;
using Gandrius.Api.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Course;

public sealed class CourseMappingTests
{
    [Fact]
    public void ATalkIsSentWithTheReplyThatIsAskedFor() =>
        Assert.Equal(
            """
            {"kind":"talk","people":[{"name":"The waiter","voice":"zilvinas"},{"name":"Ona","voice":"rima"}],
            "turns":[{"who":"The waiter","lt":"Ko norėtumėte?","en":"What would you like?"},
            {"who":"Ona","lt":"Norėčiau arbatos.","en":"I’d like some tea."},
            {"who":"The waiter","lt":"Su pienu ar be pieno?","en":"With milk or without milk?"},
            {"who":"Ona","lt":"Be pieno, prašau.","en":"Without milk, please."}],
            "questions":[{"question":"What does Ona want?","answer":"Tea without milk","wrong":["Tea with milk","Coffee without milk"],"replyTo":null},
            {"question":"What does Ona say?","answer":"Be pieno, prašau.","wrong":["Štai jūsų sąskaita.","Ko norėtumėte?"],"replyTo":3}],
            "id":"s-1","lt":"Ko norėtumėte? Norėčiau arbatos. Su pienu ar be pieno? Be pieno, prašau.","en":"At the café"}
            """.ReplaceLineEndings(""),
            JsonSerializer.Serialize<object>(new ReleasedLine("s-1", Talks.AtTheCafe).ToItem(), Json));

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };
}
