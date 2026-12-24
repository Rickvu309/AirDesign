export const pause = 30 * 60_000

type Stretch<Row> = { readonly at: string; readonly until: string; readonly rows: readonly Row[] }

export function gathered<Row>(
  rows: readonly Row[],
  span: (row: Row) => { readonly at: string; readonly until: string },
  sameKind: (a: Row, b: Row) => boolean = () => true,
): Stretch<Row>[] {
  const stretches: { at: string; until: string; rows: Row[] }[] = []
  const inOrder = rows.map((row) => ({ row, ...span(row) })).sort((a, b) => a.at.localeCompare(b.at))
  for (const { row, at, until } of inOrder) {
    const last = stretches.at(-1)
    const before = last?.rows.at(-1)
    if (
      last !== undefined &&
      before !== undefined &&
      sameKind(before, row) &&
      Date.parse(at) - Date.parse(last.until) <= pause
    ) {
      last.rows.push(row)
      if (until > last.until) last.until = until
    } else stretches.push({ at, until, rows: [row] })
  }
  return stretches
}
