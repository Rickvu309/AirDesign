import * as doom from "@airdesign/doom"

import { deckPage } from "./budget.js"
import type { DeckHost, Opened } from "./deck-host.js"
import type { Creation, OperationContext } from "./operation.js"

type Size = { readonly w: number; readonly h: number }

const longest = 180
const same = (name: string) => name.trim().toLowerCase()

async function filesOf(host: Pick<DeckHost, "list">) {
  const listed = await host.list(undefined, deckPage).catch(() => undefined)
  return listed?.ok === true ? listed.decks : []
}

export async function filmNames(host: Pick<DeckHost, "list">, { deck }: Opened): Promise<readonly string[]> {
  const files = await filesOf(host)
  return files.flatMap((other) => (other.product === "motion" && other.deck !== deck ? [other.name] : []))
}

function apartFrom(taken: ReadonlySet<string>, name: string, { w, h }: Size = { w: 2, h: 1 }) {
  const base = [...name.trim().replace(/ \(\d{1,3}\)$/u, "")].slice(0, longest).join("")
  const shape = w < h ? "upright" : w === h ? "square" : undefined
  const counted = Array.from({ length: taken.size + 1 }, (_, index) => `${base} (${String(index + 2)})`)
  return [...(shape === undefined ? [] : [`${base}, ${shape}`]), ...counted]
}

export async function firstName({ start, from }: Creation, host: Pick<DeckHost, "list">): Promise<string | undefined> {
  const { name, product } = start
  if (name === undefined || (from === undefined && product !== "motion")) return name
  const files = await filesOf(host)
  if (from !== undefined && files.find(({ deck }) => deck === from)?.product !== "motion") return name
  const taken = new Set(files.flatMap((file) => (file.product === "motion" ? [same(file.name)] : [])))
  if (!taken.has(same(name))) return name
  return apartFrom(taken, name).find((each) => !taken.has(same(each)))
}

export async function freeName(
  at: Pick<OperationContext, "filmNames" | "noted" | "view">,
  name: unknown,
  size: Size = doom.deckOf(at.view).size,
): Promise<unknown> {
  const now = doom.deckName(at.view)
  if (typeof name !== "string" || same(name) === "" || same(name) === same(now)) return name
  const taken = new Set((await at.filmNames()).map(same))
  const others = apartFrom(taken, name, size)
  if (!taken.has(same(name))) return name
  if (others.includes(now))
    return doom.slidesOf(at.view).every(({ id }) => doom.childrenOf(at.view, id).length === 0) ? now : name
  const free = others.find((each) => !taken.has(same(each))) ?? name
  at.noted((view) =>
    doom.deckName(view) === free
      ? [
          `Another film of this person is called “${name}”, so this one is “${free}”. Better, name it by what sets it apart, such as where it is shown, its language or what is new: variables({ name }). If they asked for exactly “${name}”, send it once more.`,
        ]
      : [],
  )
  return free
}
