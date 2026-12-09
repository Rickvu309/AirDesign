import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"
import type { Synced } from "./doom-deck-types.js"
import { offline } from "./doom-reach.js"

export const restyling = (before: doom.Doom, edit: Pick<doom.Edit, "writes">): boolean =>
  edit.writes.some((write) => before.nodes.get(write.node)?.type === "deck" && doom.restyles(write.prop))

const lookOf = (fold: doom.Doom) => {
  const deck = doom.deckNode(fold)
  return [deck?.theme, deck?.size, deck?.values]
}

export const restyled = (before: doom.Doom, after: doom.Doom): boolean => !doom.sameValue(lookOf(before), lookOf(after))

export function healWrites(fold: doom.Doom): readonly doom.Write[] {
  const deck = doom.deckNode(fold)
  if (deck?.theme === undefined || deck.size === undefined) return []
  const { theme, size, values } = doom.deckOf(fold)
  const rebound = doom.reboundWrites(fold, variablesOf(theme, size, values))
  const kept = [...new Set(rebound.map((write) => write.node))].flatMap((node): doom.Write[] => {
    const bound = doom.propOf(fold.nodes.get(node), "bound")
    const base = fold.revs.get(node)?.get("bound")
    return bound === undefined || base === undefined ? [] : [{ node, prop: "bound", value: bound, base }]
  })
  return rebound.length === 0 ? [] : [...rebound, ...kept]
}

type Sent = { readonly ok: true; readonly rev: number } | { readonly ok: false }

export type HealBy = {
  readonly server: () => doom.Doom
  readonly edits: () => boolean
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
  let due = false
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
    wanted: () => ready() && by.edits() && healWrites(by.server()).length > 0,
    folded: (before: doom.Doom, edit: doom.Edit) => (restyling(before, edit) ? owe() : undefined),
    reopened: (before: doom.Doom, after: doom.Doom) => (restyled(before, after) ? owe() : undefined),
    async heal(): Promise<Synced | undefined> {
      due = false
      const fold = by.server()
      const writes = by.edits() ? healWrites(fold) : []
      if (writes.length === 0) return undefined
      const edit: doom.Edit = { once: by.once(), author: by.author, writes, readBase: fold.rev }
      let answer
      try {
        answer = await by.send(edit)
      } catch (error) {
        due = true
        return by.thrown(edit.once, error)
      }
      if (answer.ok) return (await by.reach(answer.rev).catch(() => false)) ? undefined : offline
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
