#!/bin/sh
# Brings the database up to date with this commit: its tables, and the course. Vercel runs this while it builds a
# deployment, with the DATABASE_URL of that deployment. A failure stops the deployment, and the old one stays online.
set -eu
cd "$(dirname "$0")/../api"

if ! command -v dotnet > /dev/null; then
  # Vercel's build machine has no .NET, and no ICU, which .NET needs for Lithuanian text.
  dnf install -y -q libicu
  curl -fsSL https://dot.net/v1/dotnet-install.sh -o /tmp/dotnet-install.sh
  bash /tmp/dotnet-install.sh --channel 10.0 --install-dir /tmp/dotnet --no-path
  export PATH="/tmp/dotnet:$PATH"
fi
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1

dotnet publish src/Gandrius.Api -c Release -o /tmp/gandrius -v quiet
for command in migrate "import .." release; do
  # shellcheck disable=SC2086 -- "import .." is two words
  dotnet /tmp/gandrius/Gandrius.Api.dll $command
done
