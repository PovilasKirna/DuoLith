using Gandrius.Infrastructure.Email;

namespace Gandrius.Infrastructure.Tests.Email;

public sealed class EmailTemplateTests
{
    [Fact]
    public void EveryPlaceIsFilled()
    {
        var email = EmailTemplate.Load("SignInCode").Fill(new Dictionary<string, string> { ["code"] = "012345" });

        Assert.Equal("012345 is your Gandrius code", email.Subject);
        foreach (var body in new[] { email.Html, email.Text })
        {
            Assert.Contains("012345", body, StringComparison.Ordinal);
            Assert.DoesNotContain("{{", body, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void AValueIsTextAlsoInHtml()
    {
        var email = EmailTemplate.Load("NewPasskey")
            .Fill(new Dictionary<string, string> { ["when"] = "{{where}}", ["where"] = "<b>Safari</b>" });

        Assert.Contains("&lt;b&gt;Safari&lt;/b&gt;", email.Html, StringComparison.Ordinal);
        Assert.DoesNotContain("<b>Safari</b>", email.Html, StringComparison.Ordinal);
        Assert.Contains("<b>Safari</b>", email.Text, StringComparison.Ordinal);

        // What a value says is never filled in.
        Assert.Contains("{{where}}", email.Text, StringComparison.Ordinal);
    }

    [Fact]
    public void AMissingValueIsAnError() =>
        Assert.Throws<KeyNotFoundException>(() => EmailTemplate.Load("SignInCode").Fill(new Dictionary<string, string>()));
}
