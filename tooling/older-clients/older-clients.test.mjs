import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { olderClientsQuery, parseArgs, readDeckFormat, usage } from "./older-clients.mjs"

const tool = fileURLToPath(new URL("./older-clients.mjs", import.meta.url))

assert.equal(readDeckFormat("export const deckFormat = 3\n"), 3)
assert.throws(() => readDeckFormat("export const other = 3\n"), /deckFormat not found/)
assert.equal(Number.isInteger(readDeckFormat()), true)

assert.deepEqual(parseArgs([]), { hours: 72 })
assert.deepEqual(parseArgs(["--hours", "6"]), { hours: 6 })
for (const bad of [["--hours"], ["--hours", "0"], ["--hours", "1.5"], ["--hours", "9999"]])
  assert.throws(() => parseArgs(bad), /--hours takes a whole number/)

assert.deepEqual(parseArgs(["--below", "2"]), { hours: 72, below: 2 })
assert.deepEqual(parseArgs(["--hours", "6", "--below", "3"]), { hours: 6, below: 3 })
for (const bad of [["--below"], ["--below", "0"], ["--below", "x"], ["--below", "2.5"]])
  assert.throws(() => parseArgs(bad), /--below takes a whole number/)
assert.throws(() => parseArgs(["--ours", "5"]), /--ours is not an option/)
assert.deepEqual(parseArgs(["--help"]), { help: true })

const query = olderClientsQuery({ hours: 6, format: 2 })
assert.match(query, /WHERE event = 'deck_client'/)
assert.match(query, /INTERVAL 6 HOUR/)
assert.match(query, /properties\.format = 'none' OR toInt\(properties\.format\) < 2/)
assert.match(query, /count\(\) AS counted_hours/)
assert.match(query, /count\(DISTINCT distinct_id\) AS accounts/)
assert.match(query, /max\(timestamp\) AS last_request/)

const run = spawnSync(process.execPath, [tool, "--hours", "12"], { encoding: "utf8" })
assert.equal(run.status, 0, run.stderr)
assert.ok(run.stdout.includes(olderClientsQuery({ hours: 12, format: readDeckFormat() })))
const refused = spawnSync(process.execPath, [tool, "--hours", "x"], { encoding: "utf8" })
assert.equal(refused.status, 1)
assert.match(refused.stderr, /--hours takes a whole number/)

const below = spawnSync(process.execPath, [tool, "--below", "2"], { encoding: "utf8" })
assert.equal(below.status, 0, below.stderr)
assert.ok(below.stdout.includes(olderClientsQuery({ hours: 72, format: 2 })))
assert.match(below.stdout, /toInt\(properties\.format\) < 2\)/)
assert.match(below.stdout, /deck format 2 still open/)

const help = spawnSync(process.execPath, [tool, "--help"], { encoding: "utf8" })
assert.equal(help.status, 0, help.stderr)
assert.equal(help.stdout, usage)
assert.match(help.stdout, /--below F/)
assert.match(help.stdout, /A writer of format N passes --below N/)
assert.doesNotMatch(help.stdout, /SELECT/)

const stray = spawnSync(process.execPath, [tool, "--below"], { encoding: "utf8" })
assert.equal(stray.status, 1)
assert.match(stray.stderr, /--below takes a whole number/)
