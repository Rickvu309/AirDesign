import type { Piece } from "../keep/pieces.js"

const ahead = 2
const small = 4
const middling = 6

type Machine = { readonly hardwareConcurrency?: number; readonly deviceMemory?: number }

export function handsFor({ hardwareConcurrency: cores = 1, deviceMemory: memory = middling }: Machine): number {
  if (cores < 4 || memory <= small) return 1
  return cores >= 8 && memory >= 8 ? 3 : 2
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
  const fill = (turn: number) => {
    for (const one of own.slice(0, hands)) if (one.length < turn) one.push(...take(left.keys().next().value))
  }
  fill(1)
  const soon = new Set([...left.keys()].slice(0, hands * (ahead - 1)))
  own.slice(0, hands).forEach((one, at) => {
    const next = given[at]?.filter((key) => soon.has(key)) ?? []
    one.push(...next.slice(0, ahead - 1).flatMap(take))
  })
  for (let turn = 2; turn <= ahead; turn++) fill(turn)
  return own
}
