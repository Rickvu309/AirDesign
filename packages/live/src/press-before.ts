import * as doom from "@airdesign/doom"
import type { DoomRemote } from "./doom-remote.js"
import { landedOnHeld, type Pressed } from "./turn-replay.js"

const pages = 50

export type Read = (rev: number) => ReturnType<DoomRemote["since"]>

export async function logUpTo(read: Read, last: number, from = 0): Promise<readonly unknown[] | undefined> {
  const edits: unknown[] = []
  for (let rev = from, page = 0; rev < last; page += 1) {
    if (page === pages) return undefined
    const answer = await read(rev)
    const end = answer.ok ? (answer.edits.at(-1) as { readonly rev?: unknown } | undefined)?.rev : undefined
    if (!answer.ok || typeof end !== "number" || end <= rev) return undefined
    edits.push(...answer.edits)
    rev = end
  }
  return edits
}

async function fromLog(turned: Map<string, Pressed>, head: doom.Edit, pressed: Pressed, read: Read, last: doom.Rev) {
  const edits = await logUpTo(read, last).catch(() => undefined)
  const laid = edits === undefined ? undefined : landedOnHeld(doom.emptyDoom, edits)
  const steps = pressed.owned.map((name) => laid?.get(name))
  const first = steps[0]
  if (first === undefined || steps.some((step) => step === undefined)) return
  const writes = steps.flatMap((step) => step?.writes ?? [])
  const step = { once: pressed.owned[0]!, author: head.author, writes, rev: doom.rev(0) }
  turned.set(head.once, { ...pressed, logged: true, turn: { step, before: first.before }, landedOn: first.before })
}

export function pressFromLog(
  turned: Map<string, Pressed>,
  head: doom.Edit,
  server: doom.Doom,
  read: Read,
): Promise<void> | undefined {
  const pressed = turned.get(head.once)
  if (pressed?.restored !== true || pressed.landedOn !== undefined || pressed.logged === true) return undefined
  if (server.onces.has(head.once)) return undefined
  const revs = pressed.owned.map((name) => server.onces.get(name))
  if (revs.length === 0 || revs.some((rev) => rev === undefined)) return undefined
  const marked = { ...pressed, logged: true as const }
  turned.set(head.once, marked)
  return fromLog(turned, head, marked, read, doom.rev(Math.max(...(revs as readonly doom.Rev[]))))
}
