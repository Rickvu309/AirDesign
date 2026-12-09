import type * as doom from "@airdesign/doom"
import { markUnread, type Step } from "./doom-steps.js"
import { logUpTo, type Read } from "./press-before.js"
import { firstTurned, landedOnHeld, type Pressed, relayLanded } from "./turn-replay.js"

type Stacks = readonly [Step[], Step[]]

export async function reopenGap(
  asked: doom.Doom,
  opened: doom.Doom,
  [undo, redo]: Stacks,
  turned: ReadonlyMap<string, Pressed>,
  read: Read,
) {
  const firsts = [...[...undo, ...redo].map((step) => step.onces[0]), ...[...turned.values()].map(firstTurned)]
  const landedAt = (once: string | undefined) => (once === undefined ? 0 : (opened.onces.get(once) ?? 0))
  const last = Math.max(asked.rev, ...firsts.map(landedAt))
  const edits = last === asked.rev ? [] : await logUpTo(read, last, asked.rev).catch(() => undefined)
  const laid = edits === undefined ? new Map() : landedOnHeld(asked, edits)
  const unlaid = (once: string | undefined) => edits === undefined && landedAt(once) > asked.rev
  return (now: Map<string, Pressed>, stacks: Stacks, setAside: (once: string) => void) => {
    const [undoNow, redoNow] = relayLanded(now, laid, ...stacks)
    stacks[0].splice(0, stacks[0].length, ...markUnread(undoNow, unlaid))
    stacks[1].splice(0, stacks[1].length, ...markUnread(redoNow, unlaid))
    for (const [name, pressed] of now) if (unlaid(firstTurned(pressed))) setAside(name)
  }
}
