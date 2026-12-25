import { productOf, type ListedDeck } from "@/decks/deck-listing"

export type { ListedDeck } from "@/decks/deck-listing"

type Made = Pick<ListedDeck, "deck" | "product" | "size" | "copiedFrom">
export type FileSet<File> = { readonly key: string; readonly first: File | undefined; readonly files: readonly File[] }

const sizeOf = (file: Made) => (file.size === undefined ? "" : `${String(file.size.w)}x${String(file.size.h)}`)

const siblingOf = (file: Made) => `${file.copiedFrom ?? ""} ${sizeOf(file)}`

function keysOf(files: readonly Made[], gone: readonly Made[]): (file: Made) => string {
  const byId = new Map([...gone, ...files].map((file) => [file.deck, file]))
  const leads = new Map<string, string>()
  for (const file of byId.values()) {
    const same = siblingOf(file)
    const lead = leads.get(same)
    if (lead === undefined || file.deck < lead) leads.set(same, file.deck)
  }
  const held = new Map<string, string>()
  const keyOf = (file: Made): string => {
    const kept = held.get(file.deck)
    if (kept !== undefined) return kept
    held.set(file.deck, file.deck)
    const key = keyFrom(file)
    held.set(file.deck, key)
    return key
  }
  const keyFrom = (file: Made): string => {
    if (file.copiedFrom === undefined || productOf(file) !== "page") return file.deck
    const parent = byId.get(file.copiedFrom)
    if (parent === undefined) return leads.get(siblingOf(file)) === file.deck ? file.copiedFrom : file.deck
    const key = keyOf(parent)
    const first = byId.get(key) ?? parent
    return sizeOf(first) === sizeOf(file) ? file.deck : key
  }
  return keyOf
}

export function fileSets<File extends Made>(
  files: readonly File[],
  gone: readonly Made[] = [],
): readonly FileSet<File>[] {
  const keyOf = keysOf(files, gone)
  const sets = new Map<string, File[]>()
  for (const file of files) {
    const key = keyOf(file)
    const held = sets.get(key)
    if (held === undefined) sets.set(key, [file])
    else held.push(file)
  }
  return [...sets].map(([key, members]) => ({
    key,
    first: members.find(({ deck }) => deck === key),
    files: members,
  }))
}

export function setHolding<File extends Made>(
  files: readonly File[],
  deck: string,
  gone: readonly Made[] = [],
): FileSet<File> | undefined {
  return fileSets(files, gone).find((set) => set.files.some((file) => file.deck === deck))
}
