set -euo pipefail

if [ "$(uname -sm)" != "Linux x86_64" ]; then
  echo "this sets up a Linux x86_64 cloud session, not $(uname -sm)" >&2
  exit 1
fi

repo="$(cd "$(dirname "$0")/../.." && pwd)"
local="$HOME/.local"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

put() {
  local file=$1 mode=$2
  cat > "$work/put"
  cmp -s "$work/put" "$file" && return
  install -m "$mode" "$work/put" "$file.$$"
  mv "$file.$$" "$file"
}

node="$(cat "$repo/.node-version")"
node_home="$local/node-$node"
if [ ! -x "$node_home/bin/node" ]; then
  archive="node-v$node-linux-x64.tar.xz"
  for file in "$archive" SHASUMS256.txt; do
    curl -fsSL --retry 3 --retry-all-errors --connect-timeout 10 --max-time 300 -o "$work/$file" "https://nodejs.org/dist/v$node/$file"
  done
  (cd "$work" && grep " $archive\$" SHASUMS256.txt | sha256sum -c --quiet)
  mkdir -p "$work/node" "$local"
  tar xJf "$work/$archive" --no-same-owner --strip-components=1 -C "$work/node"
  rm -rf "$node_home"
  mv "$work/node" "$node_home"
fi
export PATH="$node_home/bin:$PATH"

pnpm="$(node -p 'require(process.argv[1]).packageManager.split(/[@+]/)[1]' "$repo/package.json")"
if [ ! -x "$node_home/bin/pnpm" ] || [ "$(cd / && "$node_home/bin/pnpm" --version)" != "$pnpm" ]; then
  npm install --global --prefix "$node_home" --cache "$HOME/.cache/npm" --no-update-notifier "pnpm@$pnpm"
fi
(cd "$repo" && pnpm install --frozen-lockfile)

bash "$repo/tooling/ci/postgres.sh"
postgres="$local/pgsql-18"
any_user="$local/pgsql-18-any-user"
library="$(dirname "$(find "$postgres" -name libpq.so.5 | head -1)")"
mkdir -p "$any_user"
for program in "$postgres"/usr/lib/postgresql/18/bin/*; do
  put "$any_user/$(basename "$program")" 755 << WRAPPER
#!/bin/sh
if [ "\$(id -u)" = 0 ]; then exec unshare -U --map-user=1000 --map-group=1000 "$program" "\$@"; fi
exec "$program" "\$@"
WRAPPER
done

browsers="$local/pw-browsers"
if [ -d /opt/pw-browsers ]; then
  mkdir -p "$browsers"
  (cd "$repo" && node -p '
    const { createRequire } = require("node:module")
    const { dirname, join } = require("node:path")
    const core = createRequire(createRequire(join(process.cwd(), "package.json")).resolve("@playwright/test"))
    const { browsers } = require(join(dirname(core.resolve("playwright-core/package.json")), "browsers.json"))
    browsers
      .filter(({ name }) => name.startsWith("chromium") || name === "ffmpeg")
      .map(({ name, revision }) => `${name.replaceAll("-", "_")} ${revision}`)
      .join("\n")
  ') > "$work/browsers"
  while read -r name revision; do
    installed="$(find /opt/pw-browsers -maxdepth 1 -type d -name "$name-[0-9]*" | sort -V | tail -1)"
    [ -z "$installed" ] || [ "$(readlink "$browsers/$name-$revision")" = "$installed" ] ||
      ln -sfn "$installed" "$browsers/$name-$revision"
  done < "$work/browsers"
fi

bash "$repo/tooling/cloud/pptx-judge.sh"

{
  echo "export PATH=\"$node_home/bin:\$PATH\""
  echo "export AIRDESIGN_POSTGRES_BIN=\"$any_user\""
  echo "export LD_LIBRARY_PATH=\"$library\${LD_LIBRARY_PATH:+:\$LD_LIBRARY_PATH}\""
  [ ! -d /opt/pw-browsers ] || echo "export PLAYWRIGHT_BROWSERS_PATH=\"$browsers\""
} | put "$HOME/.airdesign-env" 644
echo "ready: run '. ~/.airdesign-env' in each shell"
