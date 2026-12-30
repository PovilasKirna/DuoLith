using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Accounts;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Accounts;
using Gandrius.Application.Admin;
using Gandrius.Application.Progress;
using Gandrius.Tests.Support;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Api.Tests.Admin;

/// <summary>What someone with a role can't do to their own account.</summary>
public sealed class MemberKeyTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly ReleasedCourse _released;
    private readonly Panel? _panel;

    public MemberKeyTests(ReleasedCourse released)
    {
        _released = released;
        _panel = TestDatabase.IsAvailable ? new Panel(released) : null;
    }

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task GoogleAloneCannotChangeTheAccountOfAMember()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);
        Assert.Equal((true, true), await ReadAccountAsync(editor));

        await FakeGoogle.SignInAsync(editor.Browser, editor.Google);

        // Otherwise whoever reads their emails could add a passkey, and get in with that.
        Assert.Equal((false, true), await ReadAccountAsync(editor));
        foreach (var (method, path) in ((HttpMethod, string)[])[
            (HttpMethod.Post, "/passkeys/new"),
            (HttpMethod.Delete, $"/passkeys/{editor.Phone.Id}"),
            (HttpMethod.Post, "/two-step/new"),
            (HttpMethod.Delete, "/two-step"),
            (HttpMethod.Delete, "")])
        {
            Assert.Equal(HttpStatusCode.Forbidden, await SendAsync(editor, method, path));
        }

        await Panel.SignInAsync(editor);
        Assert.Equal(HttpStatusCode.OK, await SendAsync(editor, HttpMethod.Post, "/passkeys/new"));
    }

    [PostgresFact]
    public async Task ARequestFromBeforeTheRoleCannotAddAKey()
    {
        var person = await _panel!.NewPersonAsync();
        await using var scope = _panel.Services.CreateAsyncScope();
        var before = new RememberedLearner(person.Learner, await _released.Database.QueryAsync<Guid>(
            $"SELECT stamp FROM progress.learners WHERE id = '{person.Learner}'"));

        // It was let in with Google alone, because there was no role yet. Then the role comes, and then it goes on.
        await _released.Api.RunAsync("make-admin", $"{person.Learner}", "Ona");
        var asked = await scope.ServiceProvider.GetRequiredService<ITwoStepStore>()
            .StartAsync(before, default);

        Assert.Equal(TwoStepOutcome.SignedOut, asked.Outcome);
        Assert.Equal(HttpStatusCode.Unauthorized, await SendAsync(person, HttpMethod.Post, "/passkeys/new"));
    }

    [PostgresFact]
    public async Task ForEveryoneElseGoogleIsEnough()
    {
        var learner = await _panel!.NewPersonAsync();

        Assert.Equal((true, false), await ReadAccountAsync(learner));
        Assert.Equal(HttpStatusCode.OK, await SendAsync(learner, HttpMethod.Post, "/two-step/new"));
        Assert.Equal(HttpStatusCode.NoContent, await SendAsync(learner, HttpMethod.Delete, $"/passkeys/{learner.Phone.Id}"));
    }

    [PostgresFact]
    public async Task TheOnlyPasskeyOfAMemberStaysUntilThereIsAnotherKey()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);
        var remove = $"/passkeys/{editor.Phone.Id}";
        Assert.Equal(HttpStatusCode.UnprocessableEntity, await SendAsync(editor, HttpMethod.Delete, remove));
        Assert.Equal((true, true), await ReadAccountAsync(editor));

        await SetTwoStepsAsync(editor, isOn: true);
        Assert.Equal(HttpStatusCode.NoContent, await SendAsync(editor, HttpMethod.Delete, remove));
    }

    [PostgresFact]
    public async Task TheTwoStepsOfAMemberStayWhenThereIsNoPasskey()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);
        await SetTwoStepsAsync(editor, isOn: true);
        await SendAsync(editor, HttpMethod.Delete, $"/passkeys/{editor.Phone.Id}");

        Assert.Equal(HttpStatusCode.UnprocessableEntity, await SendAsync(editor, HttpMethod.Delete, "/two-step"));
        Assert.True(await _released.Database.QueryAsync<bool>(
            $"SELECT two_factor_enabled FROM accounts.users WHERE learner_id = '{editor.Learner}'"));

        // With no role left, it's an account like any other.
        await _released.Database.ExecuteAsync(
            $"UPDATE admin.members SET role = NULL WHERE learner_id = '{editor.Learner}'");
        Assert.Equal(HttpStatusCode.NoContent, await SendAsync(editor, HttpMethod.Delete, "/two-step"));
    }

    [PostgresFact]
    public async Task OfTwoAdminsWhoLeaveAtOnceOneStays()
    {
        await _released.Database.ExecuteAsync("UPDATE admin.members SET role = NULL");
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var jonas = await _panel.NewMemberAsync(Role.Admin, "Jonas");

        var results = await Task.WhenAll(((Panel.Person[])[ona, jonas]).Select(
            admin => SendAsync(admin, HttpMethod.Delete, "")));

        Assert.Equal([HttpStatusCode.NoContent, HttpStatusCode.UnprocessableEntity], results.Order());
        Assert.Equal(1, await _released.Database.QueryAsync<long>(
            "SELECT count(*) FROM admin.members WHERE role = 'Admin'"));
    }

    private Task SetTwoStepsAsync(Panel.Person person, bool isOn) => _released.Database.ExecuteAsync(
        $"UPDATE accounts.users SET two_factor_enabled = {isOn} WHERE learner_id = '{person.Learner}'");

    private static async Task<(bool HasJustSignedIn, bool HasRole)> ReadAccountAsync(Panel.Person person)
    {
        var account = await person.Browser.GetFromJsonAsync<JsonElement>("/api/account");
        return (account.GetProperty("hasJustSignedIn").GetBoolean(), account.GetProperty("hasRole").GetBoolean());
    }

    private static async Task<HttpStatusCode> SendAsync(Panel.Person person, HttpMethod method, string path)
    {
        using var request = new HttpRequestMessage(method, $"/api/account{path}?learner={person.Learner}");
        using var response = await person.Browser.SendAsync(request);
        return response.StatusCode;
    }
}
