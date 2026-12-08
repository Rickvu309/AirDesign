import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { olderClientsQuery, parseArgs, readDeckFormat } from "./older-clients.mjs"

const tool = fileURLToPath(new URL("./older-clients.mjs", import.meta.url))

assert.equal(readDeckFormat("export const deckFormat = 3\n"), 3)
assert.throws(() => readDeckFormat("export const other = 3\n"), /deckFormat not found/)
assert.equal(Number.isInteger(readDeckFormat()), true)

assert.deepEqual(parseArgs([]), { hours: 72 })
assert.deepEqual(parseArgs(["--hours", "6"]), { hours: 6 })
for (const bad of [["--hours"], ["--hours", "0"], ["--hours", "1.5"], ["--hours", "9999"]])
  assert.throws(() => parseArgs(bad), /--hours takes a whole number/)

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
