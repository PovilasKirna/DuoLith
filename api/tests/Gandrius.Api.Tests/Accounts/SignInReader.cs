using System.Net.Http.Json;
using Gandrius.Api.Progress;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;

namespace Gandrius.Api.Tests.Accounts;

/// <summary>Adds an address to the API that shows what its cookie says. Only the API itself can read it.</summary>
internal sealed class SignInReader : IStartupFilter
{
    private const string Url = "/test/sign-in";

    public static Task<SignIn?> ReadAsync(HttpClient browser) => browser.GetFromJsonAsync<SignIn?>(Url);

    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.Map(Url, branch => branch.Run(async context =>
            await context.Response.WriteAsJsonAsync(await context.ReadSignInAsync())));
        next(app);
    };
}
