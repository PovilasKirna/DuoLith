FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /source

# Packages are restored from the project files alone, so this layer is reused until a dependency changes.
COPY global.json Directory.Build.props ./
COPY src/Gandrius.Api/Gandrius.Api.csproj src/Gandrius.Api/
COPY src/Gandrius.Application/Gandrius.Application.csproj src/Gandrius.Application/
COPY src/Gandrius.Domain/Gandrius.Domain.csproj src/Gandrius.Domain/
COPY src/Gandrius.Infrastructure/Gandrius.Infrastructure.csproj src/Gandrius.Infrastructure/
RUN dotnet restore src/Gandrius.Api -r linux-x64 -p:PublishReadyToRun=true

COPY src/ src/
ARG VERCEL_GIT_COMMIT_SHA
RUN dotnet publish src/Gandrius.Api --no-restore -c Release -r linux-x64 --no-self-contained \
    -p:PublishReadyToRun=true -p:SourceRevisionId="$VERCEL_GIT_COMMIT_SHA" -o /app

# Chiselled: no shell or package manager, and it runs as a non-root user. "extra" adds the ICU data Lithuanian text needs.
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-composite-extra
WORKDIR /app
COPY --from=build /app ./
ENV PORT=80
EXPOSE 80
ENTRYPOINT ["dotnet", "Gandrius.Api.dll"]
