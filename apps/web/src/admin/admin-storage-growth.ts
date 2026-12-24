import type { AdminStorage, AdminStorageData } from "@airdesign/catalog"

const day = 86_400_000
const comparedDays = 7
const shownDays = 30

export type StorageDay = {
  readonly day: string
  readonly database: number
  readonly edits: number
}

export type StorageGrowth = {
  readonly days: readonly (StorageDay | { readonly day: string; readonly database: null })[]
  readonly since: { readonly day: string; readonly bytes: number } | null
}

function editBytes(tables: AdminStorage["tables"]): number {
  return tables.find((table) => table.name.endsWith(".doom_edit"))?.bytes ?? 0
}

export function storageGrowth(now: AdminStorage, readings: AdminStorageData["readings"]): StorageGrowth {
  const today = now.at.slice(0, 10)
  const last = Date.parse(today)
  const at = (days: number) => new Date(last - days * day).toISOString().slice(0, 10)
  const known = new Map<string, StorageDay>(
    readings
      .map(({ at: read, database, edits }) => ({ day: read.slice(0, 10), database, edits }))
      .filter((each) => each.day < today && each.day > at(shownDays))
      .map((each) => [each.day, each]),
  )
  const earlier = [...known.values()].sort((a, b) => a.day.localeCompare(b.day))
  const since = earlier.find((each) => each.day >= at(comparedDays)) ?? earlier.at(-1)
  known.set(today, { day: today, database: now.database, edits: editBytes(now.tables) })
  const first = Date.parse(earlier[0]?.day ?? today)
  return {
    days: Array.from({ length: (last - first) / day + 1 }, (_, back) => at((last - first) / day - back)).map(
      (each) => known.get(each) ?? { day: each, database: null },
    ),
    since: since === undefined ? null : { day: since.day, bytes: now.database - since.database },
  }
}
