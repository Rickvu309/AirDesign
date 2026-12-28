import type { Piece } from "../keep/pieces.js"

const ahead = 2

type Machine = { readonly hardwareConcurrency?: number; readonly deviceMemory?: number }

export function handsFor({ hardwareConcurrency: cores = 1, deviceMemory: memory }: Machine): number {
  if (cores < 4 || (memory ?? 4) < 4) return 1
  return cores >= 8 && (memory ?? 0) >= 8 ? 3 : 2
}

export function shared(
  pieces: readonly Piece[],
  given: readonly (readonly string[])[],
  hands: number,
  all: number,
): readonly (readonly Piece[])[] {
  const left = new Map(pieces.map((piece) => [piece.key, piece]))
  const take = (key: string | undefined): Piece[] => {
    const piece = key === undefined ? undefined : left.get(key)
    if (piece !== undefined) left.delete(piece.key)
    return piece === undefined ? [] : [piece]
  }
  const own = Array.from({ length: all }, (_, at) => take(given[at]?.find((key) => left.has(key))))
  for (let turn = 1; turn <= ahead; turn++)
    for (const one of own.slice(0, hands)) if (one.length < turn) one.push(...take(left.keys().next().value))
  return own
}
