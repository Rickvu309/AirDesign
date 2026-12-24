import { trimBacklog } from "./doom/history-backlog.js"
import { historyTrimOn } from "./doom/history-trim.js"
import { openPool } from "./platform/pool.js"
import { readDeckDatabase } from "./platform/start-settings.js"

const usage = [
  "Usage: node trim-history.js [--apply] [--rows <n>], in the API's build folder",
  "Reads DECK_DATABASE_URL. Without --apply it counts what a real run would trim and changes nothing.",
  "With --apply it trims at most --rows edits (100000 by default); run it again to carry on.",
].join("\n")

function refuse(line: string): never {
  process.stderr.write(`${line}\n${usage}\n`)
  process.exit(1)
}

const args = process.argv.slice(2)
const apply = args.includes("--apply")
const at = args.indexOf("--rows")
const rows = at === -1 ? 100_000 : Number(args[at + 1])
const known = new Set(["--apply", "--rows", ...(at === -1 ? [] : [args[at + 1]])])
if (args.some((arg) => !known.has(arg))) refuse(`Unknown argument: ${args.find((arg) => !known.has(arg))!}`)
if (!Number.isInteger(rows) || rows < 1) refuse("--rows takes a positive whole number.")
const url = readDeckDatabase(process.env)
if (typeof url !== "string") refuse(url.refusal)

const db = openPool(url, "trim-history")
let ran: number | undefined
try {
  ran = await trimBacklog(db, { apply, rows, on: historyTrimOn }, (line) => process.stdout.write(`${line}\n`))
} finally {
  await db.end()
}
if (ran === undefined) process.exit(1)
