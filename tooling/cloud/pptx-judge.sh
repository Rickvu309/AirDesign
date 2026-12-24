set -euo pipefail

sdk="10.0.405 04194d97c08e371b9a91fa0617ad23dc6b228d3f7c776201c01af1433d569f95f3f30c88c6617c3bbc70f54eb8b4c4333a8b02bdb3ec80fb684dce54e2a37da5"

read -r version sum <<< "$sdk"
source="$(cd "$(dirname "$0")" && pwd)/pptx-judge"
judge="$HOME/.cache/pptx-tools/judge"
dotnet="$HOME/.dotnet"
unpacked="$dotnet/sdk/$version/.airdesign-unpacked"
built_from="$(cat "$0" "$source"/* | sha256sum)"
if [ -e "$unpacked" ] && [ "$(cat "$judge/built-from" 2> /dev/null)" = "$built_from" ]; then
  exit 0
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
if [ ! -e "$unpacked" ]; then
  curl -fsSL --retry 3 --retry-all-errors --connect-timeout 10 --max-time 600 -o "$work/sdk.tar.gz" \
    "https://builds.dotnet.microsoft.com/dotnet/Sdk/$version/dotnet-sdk-$version-linux-x64.tar.gz"
  echo "$sum  $work/sdk.tar.gz" | sha512sum -c --quiet
  mkdir -p "$dotnet"
  tar xzf "$work/sdk.tar.gz" --no-same-owner -C "$dotnet"
  touch "$unpacked"
fi

export TMPDIR="$work" DOTNET_CLI_HOME="$work" NUGET_PACKAGES="$work/packages" NUGET_HTTP_CACHE_PATH="$work/http"
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1
cp -r "$source" "$work/source"
"$dotnet/dotnet" publish "$work/source" -c Release -o "$work/judge" --disable-build-servers -v quiet \
  -p:RestoreLockedMode=true
echo "$built_from" > "$work/judge/built-from"
mkdir -p "$(dirname "$judge")"
rm -rf "$judge"
mv "$work/judge" "$judge"
