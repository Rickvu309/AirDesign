#!/usr/bin/env bash
set -euo pipefail
echo "planted self-host walk failure for the PR 3189 review" >&2
exit 1

harness=$(cd "$(dirname "$0")/../.." && pwd)
repo_url=${WALK_REPO_URL:?set WALK_REPO_URL to the repository to clone}
commit=${WALK_COMMIT:?set WALK_COMMIT to the commit to walk}
project=${WALK_PROJECT:-airdesign}
port=${PORT:-3000}
work=$(mktemp -d)
out=${WALK_EVIDENCE:-$work/evidence}
mkdir -p "$out"
origin="http://localhost:$port"
compose() { docker compose -p "$project" "$@"; }
seconds_since() { echo $(($(date +%s) - $1)); }
step() { echo "step $1: $2 s" | tee -a "$out/steps.txt"; }
fail() {
  echo "::error title=self-host walk::$1"
  exit 1
}
container_addresses() { compose ps -q | xargs docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}'; }

sudo tcpdump -i any -nn -U -w "$work/net.pcap" 'udp port 53 or (tcp[tcpflags] & tcp-syn != 0 and tcp[tcpflags] & tcp-ack == 0)' 2>/dev/null &
dump=$!
finish() {
  sudo kill "$dump" 2>/dev/null || true
  if [ -d "$work/AirDesign" ]; then (cd "$work/AirDesign" && compose logs --no-color > "$out/compose.log" 2>&1; compose down --volumes --remove-orphans > /dev/null 2>&1 || true); fi
  echo "evidence: $out"
}
trap finish EXIT

begun=$(date +%s)
at=$(date +%s)
git clone --quiet "$repo_url" "$work/AirDesign"
cd "$work/AirDesign"
git fetch --quiet origin "$commit"
git checkout --quiet "$commit"
step "git clone" "$(seconds_since "$at")"

at=$(date +%s)
compose up --detach --wait --wait-timeout 900
step "docker compose up" "$(seconds_since "$at")"
last=$(compose logs --no-color --no-log-prefix app | tail -n 1)
echo "last start line: $last"
case "$last" in "AirDesign is ready at $origin. Sign in with any email address"*) ;; *) fail "the start log does not end with the address and how to sign in" ;; esac
compose logs --no-color --no-log-prefix app | grep -qx "Aira is off: set AIRA_ANTHROPIC_KEY to your Anthropic key to turn it on." || fail "the start log does not say how to turn Aira on"

node "$harness/tests/self-host/walk.mjs" "$origin" "$out"
total=$(seconds_since "$begun")
step "clone to an agent's slide and a PDF" "$total"
[ "$total" -lt 600 ] || fail "the walk took $total s, more than ten minutes"

addresses=$(container_addresses)
lan=$(hostname -I | awk '{ print $1 }')
if curl --silent --max-time 3 "http://$lan:$port/health" > /dev/null; then fail "port $port answers on $lan, another machine could sign in"; fi
echo "reach: $origin answers; http://$lan:$port, the address another machine would use, does not"
ask_link='const http = require("node:http"); const [host, port, email] = process.argv.slice(1); http.request({ host, port, method: "POST", path: "/sign-in/email", headers: { host: `localhost:${port}`, "content-type": "application/json" } }, (answer) => answer.pipe(process.stdout)).end(JSON.stringify({ email }))'
node -e "$ask_link" 127.0.0.1 "$port" host@example.com | grep -q '"mailInLog":true' || fail "this machine is not pointed at the server log once an account exists"
compose logs --no-color --no-log-prefix app | grep -qF "this mail to host@example.com is shown here instead." || fail "the server log holds no sign-in mail for a second account"
beside=$(docker run --rm --network "${project}_default" --entrypoint node airdesign:local -e "$ask_link" app "$port" neighbour@example.com)
[ "$beside" = '{"ok":true}' ] || fail "a container beside the app that sends a local Host was answered $beside, not a sign-in with no link"
echo "link: once an account exists this machine is pointed at the log, which holds the link; a container beside the app that sends Host localhost gets no link"
[ -z "$(docker port "$(compose ps -q postgres)")" ] || fail "Postgres is published to the host"
published=$(docker port "$(compose ps -q app)")
echo "published: $published"
[ "$published" = "$port/tcp -> 127.0.0.1:$port" ] || fail "the app is published beyond 127.0.0.1"
[ "$(compose exec -T app id -u)" != "0" ] || fail "the app runs as root"
echo "files volume: $(compose exec -T app stat -c '%U %a %n' /data /data/files /data/aira-user-secret | tr '\n' ';')"
secret=$(compose exec -T app cat /data/aira-user-secret)
if compose logs --no-color | grep -qF "$secret"; then fail "the generated secret is in the log"; fi
echo "image: $(docker image inspect airdesign:local --format '{{.Size}}' | awk '{ printf "%.0f MB", $1 / 1000000 }')"
echo "memory after the walk: $(docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' $(compose ps -q) | tr '\n' ';')"

compose down
at=$(date +%s)
compose up --detach --wait --wait-timeout 300
step "second start" "$(seconds_since "$at")"
compose logs --no-color --no-log-prefix app | grep -q "migrations 0 applied" || fail "the second start did not run setup over the kept data"
node "$harness/tests/self-host/walk.mjs" "$origin" "$out" again
addresses="$addresses $(container_addresses)"

sudo kill "$dump"
wait "$dump" || true
sudo chmod a+r "$work/net.pcap"
node "$harness/tests/self-host/outbound.mjs" "$work/net.pcap" $addresses
