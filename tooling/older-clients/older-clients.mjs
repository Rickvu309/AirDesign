import fs from "node:fs"
import { fileURLToPath } from "node:url"

const formatFile = new URL("../../packages/catalog/src/deck-format.ts", import.meta.url)

export function readDeckFormat(source = fs.readFileSync(formatFile, "utf8")) {
  const found = /export const deckFormat = (\d+)/.exec(source)
  if (found === null) throw new Error("deckFormat not found in packages/catalog/src/deck-format.ts")
  return Number(found[1])
}

export const usage = `pnpm older-clients [--hours N] [--below F]

Prints a HogQL query that lists the clients which asked for a deck in the last N hours (default 72, from 1 to 2160) with no deck format or one below F (default: the current deckFormat). A writer of format N passes --below N.

Pick a window that starts after the new stamp went live and lasts at least 24 hours. A tab still on older code counts once an hour; a tab that reloaded stops counting. No rows means no tab, chat deck view, present or guest page is on older code.
`

export function parseArgs(argv) {
  const known = new Set(["--hours", "--below", "--help"])
  const stray = argv.find((word) => word.startsWith("--") && !known.has(word))
  if (stray !== undefined) throw new Error(`${stray} is not an option. Run pnpm older-clients --help`)
  if (argv.includes("--help")) return { help: true }
  const whole = (flag, low, high, fallback) => {
    const at = argv.indexOf(flag)
    if (at === -1) return fallback
    const value = Number(argv[at + 1])
    if (!Number.isInteger(value) || value < low || value > high)
      throw new Error(`${flag} takes a whole number from ${String(low)} to ${String(high)}`)
    return value
  }
  const hours = whole("--hours", 1, 24 * 90, 72)
  const below = whole("--below", 1, 1_000_000, undefined)
  return below === undefined ? { hours } : { hours, below }
}

export function olderClientsQuery({ hours, format }) {
  return `SELECT
    properties.surface AS surface,
    properties.format AS client_format,
    count() AS counted_hours,
    count(DISTINCT distinct_id) AS accounts,
    max(timestamp) AS last_request
FROM events
WHERE event = 'deck_client'
    AND timestamp > now() - INTERVAL ${String(hours)} HOUR
    AND (properties.format = 'none' OR toInt(properties.format) < ${String(format)})
GROUP BY surface, client_format
ORDER BY last_request DESC`
}

export function report({ hours, format }) {
  return [
    `Are tabs older than deck format ${String(format)} still open? Run this HogQL in PostHog (the connector's execute-sql, or the SQL editor):`,
    "",
    olderClientsQuery({ hours, format }),
    "",
    `No rows means no tab, chat deck view, present or guest page asked for a deck with no format or a lower one in the last ${String(hours)} hours.`,
    "The API counts each account, surface and format at most once an hour, so counted_hours is not a request count. Agents over MCP and Aira are never counted. accounts counts signed-in people; every visitor with no account is one account, airdesign-api.",
    "",
  ].join("\n")
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { help, hours, below } = parseArgs(process.argv.slice(2))
    process.stdout.write(help === true ? usage : report({ hours, format: below ?? readDeckFormat() }))
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  }
}
