FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /source

# Packages are restored from the project files alone, so this layer is reused until a dependency changes.
COPY global.json Directory.Build.props .editorconfig ./
COPY src/Gandrius.Api/Gandrius.Api.csproj src/Gandrius.Api/
COPY src/Gandrius.Application/Gandrius.Application.csproj src/Gandrius.Application/
COPY src/Gandrius.Domain/Gandrius.Domain.csproj src/Gandrius.Domain/
COPY src/Gandrius.Infrastructure/Gandrius.Infrastructure.csproj src/Gandrius.Infrastructure/
RUN dotnet restore src/Gandrius.Api

COPY src/ src/
RUN dotnet publish src/Gandrius.Api --no-restore -c Release -o /app -p:OpenApiGenerateDocumentsOnBuild=false

# Chiselled: no shell or package manager, and it runs as a non-root user. "extra" adds the ICU data Lithuanian text needs.
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra
WORKDIR /app
COPY --from=build /app ./
# Vercel sends traffic to port 80 unless PORT says otherwise, and handles HTTPS before the request gets here.
ENV PORT=80 ASPNETCORE_FORWARDEDHEADERS_ENABLED=true
EXPOSE 80
ENTRYPOINT ["dotnet", "Gandrius.Api.dll"]
