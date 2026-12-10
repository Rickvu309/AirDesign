import { limits } from "@airdesign/doom"
import type { Sql } from "../platform/pool.js"
import { historyToTrim, trimHistory, type Trimmed } from "./history-trim.js"

const page = 500

export const trimOff =
  "Trimming is off in this build (historyTrimOn in apps/api/src/doom/history-trim.ts), so --apply changes nothing. Run without --apply to count."

const dueSql = `
select d.id from deck.doom d
join deck.doom_edit e on e.deck = d.id and e.rev = d.trimmed + 1
where e.landed < now() - make_interval(days => $1) and d.id > $2
order by d.id limit $3`

type Totals = Map<string, { rows: number; bytes: number; decks: number }>

function add(totals: Totals, trimmed: readonly Trimmed[]) {
  const own = new Map<string, { rows: number; bytes: number }>()
  for (const { kind, rows, bytes } of trimmed) {
    const held = own.get(kind) ?? { rows: 0, bytes: 0 }
    own.set(kind, { rows: held.rows + rows, bytes: held.bytes + bytes })
  }
  for (const [kind, { rows, bytes }] of own) {
    const held = totals.get(kind) ?? { rows: 0, bytes: 0, decks: 0 }
    totals.set(kind, { rows: held.rows + rows, bytes: held.bytes + bytes, decks: held.decks + 1 })
  }
  return trimmed.reduce((sum, each) => sum + each.rows, 0)
}

const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`
const decksOf = (count: number) => `${String(count)} ${count === 1 ? "deck" : "decks"}`

function table(totals: Totals, decks: number): readonly string[] {
  const kinds = [...totals].sort(([a], [b]) => a.localeCompare(b))
  const rows = kinds.reduce((sum, [, held]) => sum + held.rows, 0)
  const bytes = kinds.reduce((sum, [, held]) => sum + held.bytes, 0)
  return [
    ...kinds.map(
      ([kind, held]) => `${kind}: ${String(held.rows)} rows, ${megabytes(held.bytes)} from ${decksOf(held.decks)}`,
    ),
    `in all: ${String(rows)} rows, ${megabytes(bytes)} from ${decksOf(decks)}`,
  ]
}

async function* dueDecks(db: Sql): AsyncGenerator<string> {
  for (let after = ""; ;) {
    const { rows } = await db.query<{ id: string }>(dueSql, [limits.undoDays, after, page])
    for (const { id } of rows) yield id
    if (rows.length < page) return
    after = rows.at(-1)!.id
  }
}

export async function trimBacklog(
  db: Sql,
  options: { readonly apply: boolean; readonly rows: number; readonly on: boolean },
  write: (line: string) => void,
): Promise<boolean> {
  if (options.apply && !options.on) {
    write(trimOff)
    return false
  }
  const totals: Totals = new Map()
  let decks = 0
  let rows = 0
  write(
    options.apply
      ? `Trimming edit history older than ${String(limits.undoDays)} days, at most ${String(options.rows)} rows this run.`
      : `Dry run: edit history older than ${String(limits.undoDays)} days that a real run would trim. Nothing changes.`,
  )
  for await (const deck of dueDecks(db)) {
    if (options.apply && rows >= options.rows) break
    const own: Trimmed[] = []
    if (!options.apply) own.push(...(await historyToTrim(db, deck)))
    else
      for (let trimmed = await trimHistory(db, deck); trimmed.length > 0; trimmed = await trimHistory(db, deck)) {
        own.push(...trimmed)
        if (rows + own.reduce((sum, each) => sum + each.rows, 0) >= options.rows) break
      }
    const counted = add(totals, own)
    if (counted === 0) continue
    rows += counted
    decks += 1
    if (options.apply && decks % 100 === 0) write(`${String(decks)} decks so far, ${String(rows)} rows trimmed`)
  }
  for (const line of table(totals, decks)) write(line)
  if (options.apply && rows >= options.rows) write("Stopped at the row bound. Run again to carry on.")
  return true
}
