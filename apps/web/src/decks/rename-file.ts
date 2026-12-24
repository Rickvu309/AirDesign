import { deckNode } from "@airdesign/doom"
import { httpDoomRemote, memoryStorage, openDoomDeck, type DoomRemote, type DoomStorage } from "@airdesign/live"

type Save = (file: string, name: string) => Promise<boolean>
type Line = { wanted: string; saved: string; asked: number; readonly done: Promise<boolean> }
type Renamed = { readonly ok: boolean; readonly saved: string }

export async function saveName(
  file: string,
  name: string,
  remote: DoomRemote = httpDoomRemote(),
  device?: DoomStorage,
): Promise<boolean> {
  const kept = await openDoomDeck(remote, file, device === undefined ? {} : { storage: device })
  if (!kept.ok) return false
  if (kept.deck.pending().length > 0 && !(await kept.deck.sync()).ok) return false
  const opened = await openDoomDeck(remote, file, { storage: memoryStorage() })
  if (!opened.ok) return false
  const deck = deckNode(opened.deck.view())
  if (deck === undefined || !opened.deck.push([{ node: deck.id, prop: "name", value: name }]).ok) return false
  if (!(await opened.deck.sync()).ok || deckNode(opened.deck.server())?.name !== name) return false
  void kept.deck.catchUp().catch(() => undefined)
  return true
}

export function createRenamer(save: Save) {
  const lines = new Map<string, Line>()

  async function run(file: string): Promise<boolean> {
    for (;;) {
      await Promise.resolve()
      const line = lines.get(file)
      if (line === undefined) return false
      const name = line.wanted
      const ok = await save(file, name).catch(() => false)
      if (ok) line.saved = name
      if (line.wanted === name) return ok
    }
  }

  return async (file: string, name: string, before: string): Promise<Renamed | undefined> => {
    let line = lines.get(file)
    if (line === undefined) {
      line = { wanted: name, saved: before, asked: 0, done: run(file) }
      lines.set(file, line)
    } else line.wanted = name
    line.asked += 1
    const mine = line.asked
    const ok = await line.done
    if (lines.get(file) === line) lines.delete(file)
    return line.asked === mine ? { ok, saved: line.saved } : undefined
  }
}

export const renameFile = createRenamer(saveName)
