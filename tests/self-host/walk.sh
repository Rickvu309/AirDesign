#!/usr/bin/env bash
set -euo pipefail

start="docker compose up"
harness=$(cd "$(dirname "$0")/../.." && pwd)
repo_url=${WALK_REPO_URL:?set WALK_REPO_URL to the repository to clone}
commit=${WALK_COMMIT:?set WALK_COMMIT to the commit to walk}
port=${PORT:-3000}
work=$(mktemp -d)
out=${WALK_EVIDENCE:-$work/evidence}
mkdir -p "$out"
summary="$out/summary.md"
origin="http://localhost:$port"
addresses=""
stand_in=aira-stand-in
dummy_key=sk-ant-walk-dummy-not-a-real-key
operator_model=claude-opus-5-5
stand_in_tokens=15000000
upgrade_from=postgres:18.6-bookworm@sha256:f1ea2a1a4fb7b68d4836be1fdcb8a6466a89b072158bf9d97663600538c294c5
compose() { docker compose "$@"; }
found() {
  local text
  text=$(cat)
  grep -q "$@" <<< "$text"
}
export -f found
seconds_since() { echo $(($(date +%s) - $1)); }
say() { printf '%s\n' "$1" | tee -a "$summary"; }
step() { echo "step $1: $2 s" | tee -a "$out/steps.txt"; }
fail() {
  printf '\n**The walk failed:** %s\n' "$1" >> "$summary"
  echo "::error title=self-host walk::$1"
  exit 1
}
container_addresses() { compose ps -q | xargs docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}'; }
app_health() {
  local id
  id=$(compose ps -q app 2> /dev/null || true)
  [ -n "$id" ] && docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}} {{.RestartCount}}' "$id" 2> /dev/null || true
}
failed_page() {
  local kept=$1/failed-page
  [ -f "$kept/headline.txt" ] || return 0
  printf '\n' >> "$summary"
  cat "$kept/summary.md" >> "$summary"
  echo "kept the failed page: ${kept#"$out"/}"
  fail "the browser walk ($2) failed: $(cut -c 1-300 "$kept/headline.txt")"
}
browser_walk() {
  local folder=${2:-$out}
  mkdir -p "$folder"
  node "$harness/tests/self-host/walk.mjs" "$origin" "$folder" "$1" 2>&1 | tee "$folder/browser-$1.log" || {
    failed_page "$folder" "$1"
    fail "the browser walk ($1) failed: $(grep -m 1 -E 'Error|expect' "$folder/browser-$1.log" | cut -c 1-300)"
  }
}

start_stack() {
  local file=$1 label=$2 limit=$3 at
  at=$(date +%s)
  echo "run: $start"
  $start > "$out/$file.log" 2>&1 &
  up=$!
  until [ "$(app_health)" = "healthy 0" ]; do
    case "$(app_health)" in *" 0" | "") ;; *) fail "the app stopped during '$start' and restarted; its last line: $(compose logs --no-color --no-log-prefix app | grep . | tail -n 1)" ;; esac
    kill -0 "$up" 2> /dev/null || fail "'$start' stopped before the app was ready (last lines: $(tail -n 3 "$out/$file.log" | tr '\n' ' '))"
    [ "$(seconds_since "$at")" -lt "$limit" ] || fail "'$start' did not have the app ready within $limit s"
    sleep 2
  done
  step "$label: $start" "$(seconds_since "$at")"
  addresses="$addresses $(container_addresses)"
}

stop_stack() {
  compose down > /dev/null 2>&1
  wait "$up" 2> /dev/null || true
}

refused_start() {
  local setting=$1 at output code lines took
  shift
  at=$(date +%s)
  set +e
  output=$(timeout 60 docker compose --progress quiet run --rm --no-deps -T "${@/#/-e}" app 2>&1)
  code=$?
  set -e
  took=$(seconds_since "$at")
  [ "$code" -ne 124 ] || fail "a start with $* did not stop: it was still running after 60 s"
  lines=$(printf '%s\n' "$output" | grep -c .)
  [ "$code" -ne 0 ] || fail "a start with $* started anyway"
  [ "$lines" -eq 1 ] || fail "a start with $* printed $lines lines, not one sentence: $output"
  case "$output" in "$setting "*) ;; *) fail "a start with $* did not name $setting first: $output" ;; esac
  [ "$took" -le 30 ] || fail "a start with $* took $took s to stop"
  echo "refused: $* -> $output"
  say "| \`$*\` | stopped in $took s, exit $code | $output |"
}

sudo tcpdump -i any -nn -U -w "$work/net.pcap" 'udp or (tcp[tcpflags] & tcp-syn != 0 and tcp[tcpflags] & tcp-ack == 0) or (ip6 and ip6[6] == 6 and ip6[53] & 0x12 == 0x02)' 2> /dev/null &
dump=$!
finish() {
  if [ -z "${outbound_done:-}" ] && [ -d "$work/AirDesign" ]; then (cd "$work/AirDesign" && outbound_report && [ "${verdict:-0}" -eq 0 ] || echo "::error title=self-host walk::${outbound##*$'\n'}") || true; fi
  sudo kill "$dump" 2> /dev/null || true
  [ -z "${dump_off:-}" ] || sudo kill "$dump_off" 2> /dev/null || true
  docker logs "$stand_in" > "$out/stand-in.log" 2>&1 || true
  docker rm -f "$stand_in" > /dev/null 2>&1 || true
  if [ -d "$work/AirDesign" ]; then (cd "$work/AirDesign" && compose logs --no-color > "$out/compose.log" 2>&1; compose down --volumes --remove-orphans > /dev/null 2>&1 || true); fi
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then cat "$summary" >> "$GITHUB_STEP_SUMMARY"; fi
  echo "evidence: $out"
}
outbound_report() {
  [ -z "${outbound_done:-}" ] || return 0
  outbound_done=1
  sudo kill "$dump" 2> /dev/null || true
  wait "$dump" 2> /dev/null || true
  sudo chmod a+r "$work/net.pcap"
  [ -n "${addresses// /}" ] || return 0
  printf '\n## Outside hosts\n\n' >> "$summary"
  set +e
  outbound=$(node "$harness/tests/self-host/outbound.mjs" "$work/net.pcap" $addresses)
  verdict=$?
  set -e
  printf '%s\n' "$outbound"
  say "Measured from packets on the runner, not from the app: every TCP connection and UDP packet, over IPv4 and IPv6, that the running containers sent during every start, named from the lookups the runner answered. A connection to an address no lookup gave is listed by its address. Building the image is not counted: it downloads the base images and the packages, as any build does."
  say ""
  verdict_line=${outbound##*$'\n'}
  say "- ${verdict_line#outbound: }"
  say "- Allowed: exactly raw.githubusercontent.com, for the Google Fonts files a deck names. \`FONT_LIBRARY=off\` allows none; \`apps/api/src/self-host-outbound.test.ts\` holds both. A real Aira key adds Anthropic's API, or the address in \`ANTHROPIC_BASE_URL\`."
}
trap finish EXIT

say "# Self-host walk"
say ""
say "A fresh clone of commit \`$commit\` on a clean GitHub runner with Docker, started with the README's command and driven in a real browser. Nothing here uses an account with any outside service, a real key or a secret."
say ""

begun=$(date +%s)
at=$(date +%s)
git clone --quiet "$repo_url" "$work/AirDesign"
cd "$work/AirDesign"
git fetch --quiet origin "$commit"
git checkout --quiet "$commit"
step "git clone" "$(seconds_since "$at")"

block=$(awk '/^## Run it yourself/ { found = 1 } found && /^\x60\x60\x60sh/ { inside = 1; next } inside && /^\x60\x60\x60/ { exit } inside' README.md)
[ "$(printf '%s\n' "$block" | tail -n 1)" = "$start" ] || fail "the README's run command is '$(printf '%s\n' "$block" | tail -n 1)', not '$start', the command this walk runs"
start_stack up-1 "first start" 900
if grep -qiE "pull access denied|docker login" "$out/up-1.log"; then fail "'$start' asked for a Docker sign-in: $(grep -iE "pull access denied|docker login" "$out/up-1.log" | head -n 1)"; fi
last=$(compose logs --no-color --no-log-prefix app | tail -n 1)
echo "last start line: $last"
case "$last" in "AirDesign is ready at $origin. Sign in with any email address"*) ;; *) fail "the start log does not end with the address and how to sign in" ;; esac
aira_off_log="Aira is off: set AIRA_ANTHROPIC_KEY to your Anthropic key to turn it on."
compose logs --no-color --no-log-prefix app | found -x "$aira_off_log" || fail "the start log does not say how to turn Aira on"

browser_walk first
total=$(seconds_since "$begun")
step "clone to an agent's slide and a PDF" "$total"
[ "$total" -lt 600 ] || fail "the walk took $total s, more than ten minutes"

say "## One command"
say ""
say "The walk ran \`$start\`, the README's command word for word, in the cloned folder. It asked for no Docker sign-in. From \`git clone\` to a saved deck, a PDF that opens and a slide an agent added over MCP took $total s, under the ten minutes allowed."
say ""
say "| Step | Seconds |"
say "|---|---|"
grep -v "^step clone to" "$out/steps.txt" | while IFS= read -r row; do
  name=${row#step }
  took=${name##*: }
  say "| ${name%: *} | ${took% s} |"
done
node -e 'for (const { name, seconds } of require(process.argv[1]).timings) console.log(`| ${name} | ${seconds.toFixed(0)} |`)' "$out/walk.json" | tee -a "$summary"
say ""

addresses=$(container_addresses)
lan=$(hostname -I | awk '{ print $1 }')
if curl --silent --max-time 3 "http://$lan:$port/health" > /dev/null; then fail "port $port answers on $lan, another machine could sign in"; fi
echo "reach: $origin answers; http://$lan:$port, the address another machine would use, does not"
ask_link='const http = require("node:http"); const [host, port, email] = process.argv.slice(1); http.request({ host, port, method: "POST", path: "/sign-in/email", headers: { host: `localhost:${port}`, "content-type": "application/json" } }, (answer) => answer.pipe(process.stdout)).end(JSON.stringify({ email }))'
node -e "$ask_link" 127.0.0.1 "$port" host@example.com | found '"mailInLog":true' || fail "this machine is not pointed at the server log once an account exists"
compose logs --no-color --no-log-prefix app | found -F "this mail to host@example.com is shown here instead." || fail "the server log holds no sign-in mail for a second account"
beside=$(docker run --rm --network airdesign_default --entrypoint node airdesign:local -e "$ask_link" app "$port" neighbour@example.com)
[ "$beside" = '{"ok":true}' ] || fail "a container beside the app that sends a local Host was answered $beside, not a sign-in with no link"
echo "link: once an account exists this machine is pointed at the log, which holds the link; a container beside the app that sends Host localhost gets no link"
[ -z "$(docker port "$(compose ps -q postgres)")" ] || fail "Postgres is published to the host"
published=$(docker port "$(compose ps -q app)")
echo "published: $published"
[ "$published" = "$port/tcp -> 127.0.0.1:$port" ] || fail "the app is published beyond 127.0.0.1"
[ "$(compose exec -T app id -u)" != "0" ] || fail "the app runs as root"
echo "files volume: $(compose exec -T app stat -c '%U %a %n' /data /data/files /data/aira-user-secret | tr '\n' ';')"
secret=$(compose exec -T app cat /data/aira-user-secret)
logs=$(compose logs --no-color)
if found -F "$secret" <<< "$logs"; then fail "the generated secret is in the log"; fi
image_mb=$(docker image inspect airdesign:local --format '{{.Size}}' | awk '{ printf "%.0f", $1 / 1000000 }')
echo "image: $image_mb MB"
memory=$(docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' $(compose ps -q))
echo "memory after the walk: $(tr '\n' ';' <<< "$memory")"
memory_mb=$(node "$harness/tests/self-host/readme-sizes.mjs" memory <<< "$memory")
readme_sizes=$(node "$harness/tests/self-host/readme-sizes.mjs" check "$image_mb" "$memory_mb" < README.md) || fail "$readme_sizes"
say "$readme_sizes"
say ""

say "## Aira with no key"
say ""
say "- The start log says: $aira_off_log"
say "- The editor says: $(node -p 'require(process.argv[1]).airaOff' "$out/walk.json")"
say ""

stop_stack
cp .env.example .env
start_stack up-2 "second start, with .env.example copied" 300
compose logs --no-color --no-log-prefix app | found "migrations 0 applied" || fail "the second start did not run setup over the kept data"
browser_walk again
addresses="$addresses $(container_addresses)"
say "## Copying .env.example"
say ""
say "The second start ran \`cp .env.example .env\` and \`$start\` again. It started over the kept data, and the same account signed back in and found its deck."
say ""

say "## A missing or wrong setting"
say ""
say "Each start below is \`docker compose run app\` with one setting given, the last one misspelled. Each must stop within seconds with one sentence that names the setting and what to put there."
say ""
say "| Setting given | Result | What the start printed |"
say "|---|---|---|"
refused_start SMTP_FROM "SMTP_URL=smtp://mail.example.com:587"
refused_start PUBLIC_ORIGIN "PUBLIC_ORIGIN=decks.example.com"
refused_start FONT_LIBRARY "FONT_LIBRARY=yes"
refused_start PUBLC_ORIGIN "PUBLC_ORIGIN=https://decks.example.com"
say ""

stop_stack
rm .env
printf '%s\n' "AIRA_ANTHROPIC_KEY=$dummy_key" "AIRA_MODEL=$operator_model" "ANTHROPIC_BASE_URL=http://$stand_in:8080" > .env
compose create > "$out/create-3.log" 2>&1 || fail "docker compose create did not make the stack's network: $(tail -n 3 "$out/create-3.log" | tr '\n' ' ')"
docker run --detach --name "$stand_in" --network airdesign_default --volume "$harness/tests/self-host:/stand-in:ro" --entrypoint node airdesign:local /stand-in/anthropic-stand-in.mjs 8080 "$stand_in_tokens" > /dev/null
timeout 30 bash -c "until docker logs $stand_in 2>&1 | found 'stand-in listening'; do sleep 1; done" || fail "the stand-in for Anthropic did not start"
start_stack up-3 "third start, the README's way: a .env with only an Aira key, no copy of .env.example" 300
logs=$(compose logs --no-color --no-log-prefix app)
if found -F "$aira_off_log" <<< "$logs"; then fail "the start with a key still says Aira is off"; fi
addresses="$addresses $(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' "$stand_in")"
browser_walk aira
addresses="$addresses $(container_addresses) $(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' "$stand_in")"
docker logs "$stand_in" > "$out/stand-in.log" 2>&1
asked=$(grep -c '"path":"/v1/messages' "$out/stand-in.log" || true)
[ "$asked" -gt 0 ] || fail "Aira's stand-in for Anthropic was never asked"
if grep '"path"' "$out/stand-in.log" | grep -v "\"key\":\"$dummy_key\"" | found .; then fail "a request reached the stand-in without the operator's key"; fi
if grep '"path"' "$out/stand-in.log" | grep -v "\"model\":\"$operator_model\"" | found .; then fail "a request reached the stand-in without the operator's model"; fi
if grep -q '"answered":"404"' "$out/stand-in.log"; then fail "Aira asked the stand-in for something other than a message"; fi
slides=$(node -p 'const s = require(process.argv[1]).airaSlides; `${s.before} to ${s.after}`' "$out/walk.json")
spent=$(node -p 'const s = require(process.argv[1]).airaSpent; `${s.first.toFixed(2)} dollars after the first request and ${s.after.toFixed(2)} after the second`' "$out/walk.json")
say "## Aira on the operator's own key, the README's way"
say ""
say "The third start followed the README: it removed \`.env\` and wrote one with only three lines, no copy of \`.env.example\`: \`AIRA_ANTHROPIC_KEY=$dummy_key\` (a dummy, not a real key), \`AIRA_MODEL=$operator_model\` and \`ANTHROPIC_BASE_URL=http://$stand_in:8080\`, a small stand-in for Anthropic's Messages API running beside the app. The stand-in joined the stack's network before \`$start\`, so no container joins it while the browser loads a page. In the browser the walk asked Aira \"Add a slide.\" twice and the deck went from $slides slides."
say ""
say "- No allowance, shared ceiling or country check of the hosted service applied: the stand-in counted $stand_in_tokens output tokens for each answer, so this account, made minutes before, had spent $spent: past the hosted service's 4 dollars an account and 50 dollars shared by new accounts, and the second request was still answered. Aira's usage said no allowance and no country check."
say ""
say "- The stand-in answered $asked requests, every one with the key \`$dummy_key\` and the model \`$operator_model\`."
say "- No request went to Anthropic or to any host of ours: the list below is every outside host the containers reached."
say ""
docker rm -f "$stand_in" > /dev/null
stop_stack

server_version() { compose exec -T postgres psql -U postgres -Atc "show server_version" | cut -d " " -f 1; }
upgrade_to=$(awk '$1 == "image:" && $2 ~ /^postgres:/ { print $2 }' compose.yaml)
compose down --volumes > /dev/null 2>&1
rm -f .env
printf 'services:\n  postgres:\n    image: %s\n' "$upgrade_from" > compose.override.yaml
start_stack up-4 "fourth start, on the Postgres before this one" 300
before=$(server_version)
browser_walk first "$out/upgrade"
stop_stack
rm compose.override.yaml
start_stack up-5 "fifth start, the same volumes on compose.yaml's Postgres" 300
after=$(server_version)
[ "$before" != "$after" ] || fail "the upgrade started and ended on PostgreSQL $before"
case "$upgrade_to" in "postgres:$after-"*) ;; *) fail "the upgrade ended on PostgreSQL $after, not $upgrade_to" ;; esac
compose logs --no-color --no-log-prefix app | found "migrations 0 applied" || fail "the start on PostgreSQL $after did not run setup over the kept data"
browser_walk again "$out/upgrade"
stop_stack
say "## Upgrading PostgreSQL"
say ""
say "A person who started on the image before this one (\`${upgrade_from%@*}\`, PostgreSQL $before) signed in and made a deck. The walk stopped it and started \`$start\` again on the same volumes with \`compose.yaml\`'s image (\`${upgrade_to%@*}\`, PostgreSQL $after): setup ran over the kept data, and the same account signed back in and found its deck."
say ""

outbound_report
[ "$verdict" -eq 0 ] || fail "${outbound##*$'\n'}"
say ""

compose down --volumes > /dev/null 2>&1
cp .env.example .env
sed -i 's/^# FONT_LIBRARY=off$/FONT_LIBRARY=off/' .env
grep -qx "FONT_LIBRARY=off" .env || fail ".env.example has no '# FONT_LIBRARY=off' line to turn on"
sudo tcpdump -i any -nn -U -w "$work/net-off.pcap" 'udp or (tcp[tcpflags] & tcp-syn != 0 and tcp[tcpflags] & tcp-ack == 0) or (ip6 and ip6[6] == 6 and ip6[53] & 0x12 == 0x02)' 2> /dev/null &
dump_off=$!
start_stack up-off "sixth start, with FONT_LIBRARY=off and no kept data" 300
off_addresses=$(container_addresses)
browser_walk library-off
off_addresses="$off_addresses $(container_addresses)"
stop_stack
sudo kill "$dump_off" 2> /dev/null || true
wait "$dump_off" 2> /dev/null || true
dump_off=""
sudo chmod a+r "$work/net-off.pcap"
set +e
off_outbound=$(WALK_FONT_LIBRARY=off node "$harness/tests/self-host/outbound.mjs" "$work/net-off.pcap" $off_addresses)
off_verdict=$?
set -e
printf '%s\n' "$off_outbound"
off_line=${off_outbound##*$'\n'}
say "## No outside host at all"
say ""
say "After the timed part, the sixth start removed the kept data, copied \`.env.example\` with its \`FONT_LIBRARY=off\` line turned on, and ran \`$start\` with a packet capture of its own. A new account made a deck in House, whose IBM Plex Sans the image carries. An agent added a slide with a chart and the line \"$(node -p 'require(process.argv[1]).libraryOff.line' "$out/walk.json")\" in Lora, a family the image does not carry, so it is drawn in Geist. The PDF export held $(node -p 'require(process.argv[1]).libraryOff.pages' "$out/walk.json") pages with that line in their text, and the editor said: $(node -p 'require(process.argv[1]).libraryOff.notice' "$out/walk.json")"
say ""
say "- ${off_line#outbound: }"
say "- Allowed with \`FONT_LIBRARY=off\`: none."
say ""
[ "$off_verdict" -eq 0 ] || fail "$off_line"
say "The whole walk, with all six starts and the four refused ones, passed in $(seconds_since "$begun") s."
