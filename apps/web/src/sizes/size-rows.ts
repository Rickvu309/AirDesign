import type { AiraNow } from "@/aira/aira-remote"
import type { FileSet, ListedDeck } from "@/decks/file-sets"
import { placeAt, places, sameSize, type Place, type PlaceId, type Size } from "./ad-places"

export type SizeFile = ListedDeck & { readonly doom: { readonly rev: number } }
type RowState = "open" | "waiting" | "making" | "ready" | "unfinished" | "missing"
export type SizeRow = {
  readonly key: string
  readonly place: Place | undefined
  readonly size: Size
  readonly file: SizeFile | undefined
  readonly state: RowState
}
export type Asked = {
  readonly places: readonly PlaceId[]
  readonly text: string
  readonly after: number
  readonly seen: boolean
}

const unknownSize: Size = { w: 1, h: 1 }

export function sizeRows({
  set,
  first,
  asked,
  working,
  at,
  unfinished,
}: {
  readonly set: FileSet<SizeFile> | undefined
  readonly first: Pick<SizeFile, "deck" | "size">
  readonly asked: Asked | undefined
  readonly working: boolean
  readonly at: string | undefined
  readonly unfinished: AiraNow["unfinished"]
}): { readonly made: readonly SizeRow[]; readonly unmade: readonly SizeRow[] } {
  const copies = (set?.files ?? [])
    .filter((file) => file.deck !== first.deck)
    .toSorted((one, other) => Date.parse(one.created) - Date.parse(other.created))
  const taken = new Set<string>()
  const half = (file: SizeFile) =>
    unfinished.some(({ deck, rev }) => deck === file.deck && (rev === 0 || file.doom.rev <= rev))
  const stateOf = (file: SizeFile): RowState => {
    if (working && file.deck === at) return "making"
    if (!half(file)) return "ready"
    return working ? "waiting" : "unfinished"
  }
  const placed = places.flatMap((place): SizeRow[] => {
    if (sameSize(place.size, first.size)) return []
    const file = copies.find(({ size }) => sameSize(size, place.size))
    if (file !== undefined) taken.add(file.deck)
    const wanted = asked?.places.includes(place.id) === true
    const state = file !== undefined ? stateOf(file) : !wanted ? "open" : working ? "waiting" : "missing"
    return [{ key: place.id, place, size: place.size, file, state }]
  })
  const others = copies
    .filter(({ deck }) => !taken.has(deck))
    .map((file): SizeRow => {
      const size = file.size ?? unknownSize
      return { key: file.deck, place: placeAt(size), size, file, state: stateOf(file) }
    })
  const inPlace = placed.filter(({ state }) => state !== "open")
  return { made: [...inPlace, ...others], unmade: placed.filter(({ state }) => state === "open") }
}
