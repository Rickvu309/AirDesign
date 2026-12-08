import fs from "node:fs"
import { fileURLToPath } from "node:url"

const formatFile = new URL("../../packages/catalog/src/deck-format.ts", import.meta.url)

export function readDeckFormat(source = fs.readFileSync(formatFile, "utf8")) {
  const found = /export const deckFormat = (\d+)/.exec(source)
  if (found === null) throw new Error("deckFormat not found in packages/catalog/src/deck-format.ts")
  return Number(found[1])
}

export function parseArgs(argv) {
  const at = argv.indexOf("--hours")
  if (at === -1) return { hours: 72 }
  const hours = Number(argv[at + 1])
  if (!Number.isInteger(hours) || hours < 1 || hours > 24 * 90)
    throw new Error("--hours takes a whole number from 1 to 2160")
  return { hours }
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
    process.stdout.write(report({ ...parseArgs(process.argv.slice(2)), format: readDeckFormat() }))
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  }
}
