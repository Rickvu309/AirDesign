import { openPool } from "./platform/pool.js"
import { readSessionDatabase } from "./platform/start-settings.js"
import { waitlistReport } from "./waitlist/waitlist.js"

const usage = [
  "Usage: node pro-waitlist.js [--addresses], in the API's build folder",
  "Reads SESSION_DATABASE_URL. Without --addresses it prints only how many addresses are on the Pro waitlist.",
  "With --addresses it also prints each address and when it first joined, oldest first.",
].join("\n")

function refuse(line: string): never {
  process.stderr.write(`${line}\n${usage}\n`)
  process.exit(1)
}

const args = process.argv.slice(2)
const unknown = args.find((arg) => arg !== "--addresses")
if (unknown !== undefined) refuse(`Unknown argument: ${unknown}`)
const url = readSessionDatabase(process.env)
if (typeof url !== "string") refuse(url.refusal)

const db = openPool(url, "pro-waitlist")
try {
  await waitlistReport(db, args.includes("--addresses"), (line) => process.stdout.write(`${line}\n`))
} finally {
  await db.end()
}
