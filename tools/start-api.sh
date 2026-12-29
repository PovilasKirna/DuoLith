#!/bin/sh
# Starts the API for the website on http://localhost:5104, with the course from this folder.
set -eu
cd "$(dirname "$0")/.."
: "${DATABASE_URL:?should name a Postgres database, such as postgresql://postgres@localhost:5432/gandrius}"

dotnet build api/src/Gandrius.Api -c Release -v quiet
dotnet run --project api/src/Gandrius.Api -c Release --no-build -- deploy "$PWD"
exec dotnet run --project api/src/Gandrius.Api -c Release --no-build
