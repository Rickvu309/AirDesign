import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"
import type { Synced } from "./doom-deck-types.js"
import { offline } from "./doom-reach.js"

export const restyling = (before: doom.Doom, edit: Pick<doom.Edit, "writes">): boolean =>
  edit.writes.some((write) => before.nodes.get(write.node)?.type === "deck" && doom.restyles(write.prop))

const rebinding = (before: doom.Doom, edit: Pick<doom.Edit, "writes">): boolean =>
  edit.writes.some(
    (write) =>
      write.prop === "bound" && !doom.sameValue(doom.propOf(before.nodes.get(write.node), "bound"), write.value),
  )

export const healWrites = (fold: doom.Doom): readonly doom.Write[] => doom.healWrites(fold, variablesOf)

export function healEdit(fold: doom.Doom, once: () => string, author: doom.Author): doom.Edit | undefined {
  const writes = doom.firstPiece(healWrites(fold))
  return writes.length === 0 ? undefined : doom.onTop(fold, { once: once(), author, writes, readBase: fold.rev })
}

type Sent = { readonly ok: true; readonly rev: number } | { readonly ok: false }

export type HealBy = {
  readonly server: () => doom.Doom
  readonly edits: () => boolean
  readonly waiting: () => boolean
  readonly send: (edit: doom.Edit) => Promise<Sent>
  readonly once: () => string
  readonly author: doom.Author
  readonly reach: (rev: number) => Promise<boolean>
  readonly catchUp: () => Promise<unknown>
  readonly thrown: (once: string, error: unknown) => Synced
  readonly pause: (ms: number) => Promise<void>
  readonly kick: () => void
}

const firstPause = 100

const longestPause = 800

export function healerOf(by: HealBy) {
  let due = true
  let tries = 0
  let lost = 0
  let paused = false
  const owe = () => {
    due = true
    tries = 0
    lost = 0
  }
  const ready = () => due && !paused
  const wait = () => {
    paused = true
    const ms = Math.min(firstPause * 2 ** lost, longestPause)
    lost += 1
    void by.pause(ms).then(() => {
      paused = false
      if (due) by.kick()
    })
  }
  return {
    due: ready,
    wanted() {
      if (!ready() || !by.edits() || by.waiting()) return false
      due = healWrites(by.server()).length > 0
      return due
    },
    folded: (before: doom.Doom, edit: doom.Edit) =>
      restyling(before, edit) || (edit.author.id !== by.author.id && rebinding(before, edit)) ? owe() : undefined,
    owe,
    async heal(): Promise<Synced | undefined> {
      due = false
      const fold = by.server()
      const edit = by.edits() ? healEdit(fold, by.once, by.author) : undefined
      if (edit === undefined) return undefined
      let answer
      try {
        answer = await by.send(edit)
      } catch (error) {
        due = true
        return by.thrown(edit.once, error)
      }
      if (answer.ok) {
        due = true
        return (await by.reach(answer.rev).catch(() => false)) ? undefined : offline
      }
      await by.catchUp().catch(() => undefined)
      if (by.server().rev !== fold.rev) {
        due = true
        wait()
        return undefined
      }
      tries += 1
      if (tries < 3) due = true
      return undefined
    },
  }
}
