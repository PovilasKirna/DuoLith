#!/bin/sh
# Brings the database up to date with this commit: its tables, the course and the recordings. Vercel runs this while it builds a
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

# Without this key, the new recordings would be on the list but not in the store, and those lines would be silent.
[ -z "${VERCEL:-}" ] || : "${BLOB_READ_WRITE_TOKEN:?is missing in the settings of this project}"

dotnet publish src/Gandrius.Api -c Release -o /tmp/gandrius -v quiet
dotnet /tmp/gandrius/Gandrius.Api.dll deploy ..
