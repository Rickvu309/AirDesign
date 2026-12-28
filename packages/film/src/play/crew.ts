import { isFlat } from "../film.js"
import type { Piece } from "../keep/pieces.js"
import type { FromDrawer } from "../work/messages.js"
import { type Drawer, drawerOf, type Order } from "./drawer.js"
import { handsFor, shared } from "./hands.js"

type Asked = Extract<Order, { kind: "pieces" }>
type Source = Parameters<typeof drawerOf>[0]
type Heard = Parameters<Parameters<typeof drawerOf>[1]>[0]

const keeping = (get: Source["media"]): Source["media"] => {
  const held = new Map<string, Promise<Blob>>()
  return async (id) => {
    const found = held.get(id) ?? get(id)
    held.set(id, found)
    found.catch(() => held.delete(id))
    return found
  }
}

export type Crew = Drawer & { readonly hands: (pieces: readonly Pick<Piece, "shot">[]) => number }

export function crewOf(
  { media, face, icon }: Source,
  hear: (message: Heard) => void,
  again: () => void,
  over: (reason: string) => void,
): Crew {
  const source: Source = { media: keeping(media), face: keeping(face), icon: keeping(icon) }
  const most = handsFor(navigator)
  const helpers: Drawer[] = []
  let given: readonly (readonly string[])[] = []
  let asked: Asked | null = null
  let lost = false
  let closed = false

  const heard = (message: Exclude<FromDrawer, { kind: "media" | "lost" }>) => {
    hear(message)
    if (asked === null || (message.kind !== "ready" && message.kind !== "failed") || message.key === null) return
    const { key } = message
    if (!asked.pieces.some((each) => each.key === key)) return
    asked = { ...asked, pieces: asked.pieces.filter((each) => each.key !== key) }
    share()
  }

  const lead = drawerOf(source, heard, again, (reason) => {
    close()
    over(reason)
  })

  const hands = (pieces: readonly Pick<Piece, "shot">[]) =>
    lost || !pieces.every(({ shot }) => isFlat(shot)) ? 1 : Math.min(most, Math.max(1, pieces.length))

  function share() {
    if (asked === null || closed) return
    const { pieces, ...rest } = asked
    const count = hands(pieces)
    while (helpers.length < count - 1) helpers.push(helper())
    const next = shared(pieces, given, count, helpers.length + 1)
    given = next.map((each) => each.map(({ key }) => key))
    next.forEach((own, at) => (at === 0 ? lead : helpers[at - 1]!).ask({ ...rest, pieces: own }))
  }

  function helper(): Drawer {
    const retire = () => {
      lost = true
      for (const each of helpers.splice(0)) each.close()
      given = given.slice(0, 1)
      share()
    }
    const heardHelper: typeof heard = (message) => {
      if (message.kind === "failed") retire()
      else heard(message)
    }
    return drawerOf(source, heardHelper, share, retire)
  }

  function close() {
    closed = true
    for (const each of [lead, ...helpers]) each.close()
  }

  return {
    hands,
    close,
    ask(message) {
      if (message.kind !== "pieces") {
        lead.ask(message)
        return
      }
      asked = message
      share()
    },
  }
}
