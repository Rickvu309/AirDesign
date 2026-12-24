import { type Doom, type Paint, type Write, embeddedPng, sameValue } from "../model/index.js"

const painted = (write: Write): readonly Paint[] =>
  (write.prop === "fills" || write.prop === "strokes") && Array.isArray(write.value)
    ? (write.value as readonly Paint[])
    : []

export function embeddedPictures(writes: readonly Write[]): ReadonlyMap<string, Uint8Array> {
  const found = new Map<string, Uint8Array>()
  for (const write of writes)
    for (const paint of painted(write)) {
      if (paint.kind !== "image" || found.has(paint.asset)) continue
      const bytes = embeddedPng(paint.asset)
      if (bytes !== null) found.set(paint.asset, bytes)
    }
  return found
}

export function withStoredPictures(
  fold: Doom,
  writes: readonly Write[],
  stored: ReadonlyMap<string, string>,
): readonly Write[] {
  if (stored.size === 0) return writes
  const written = new Map<string, number>()
  const cell = ({ node, prop }: Write) => `${node}/${prop}`
  for (const write of writes) written.set(cell(write), (written.get(cell(write)) ?? 0) + 1)
  return writes.flatMap((write) => {
    const paints = painted(write)
    if (!paints.some((paint) => paint.kind === "image" && stored.has(paint.asset))) return [write]
    const value = paints.map((paint) =>
      paint.kind === "image" ? { ...paint, asset: stored.get(paint.asset) ?? paint.asset } : paint,
    )
    const now = (fold.nodes.get(write.node) as Readonly<Record<string, unknown>> | undefined)?.[write.prop]
    return written.get(cell(write)) === 1 && sameValue(now, value) ? [] : [{ ...write, value }]
  })
}
