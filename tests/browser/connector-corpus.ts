import * as doom from "../../packages/doom/src/index.ts"
import { corpus, slideOf } from "../../packages/doom/src/testing/connector-corpus.ts"
import { plainTheme } from "../../packages/doom/src/testing/doom-fixtures-art.ts"
import type { Stack } from "./api-stack"
import type { Opened } from "./editor-deck"

type Write = { readonly node: string; readonly prop: string; readonly value: unknown }

export function diagramWrites(index: number, slide: string, prefix: string) {
  const grown = doom.doomFromTree({ theme: plainTheme, slides: [slideOf(corpus[index]!)] })
  const own = grown.slides[0]!
  const inside = new Set(doom.descendantsOf(grown.doom, own).map((node) => node.id as string))
  const kept = grown.edit.writes.filter((write) => inside.has(write.node))
  const placed = kept.map((write) => {
    const parent = write.value as { readonly id?: string } | null
    return write.prop === "parent" && parent?.id === own ? { ...write, value: { ...parent, id: slide } } : write
  })
  const renamed = (id: string) => id.replace(/^n:/, `${prefix}:`)
  const writes: readonly Write[] = JSON.parse(JSON.stringify(placed).replace(/"n:(\d+)"/g, `"${prefix}:$1"`))
  const ids = Object.fromEntries(Object.entries(grown.ids).map(([name, id]) => [name, renamed(id)]))
  return { grown, own, writes, ids }
}

export async function landWrites(stack: Stack, opened: Opened, writes: readonly Write[]) {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const placeholders = ["s:4", "s:5"].map((node) => ({ node, prop: "parent", value: null }))
  const edit = { once: "corpus", author: { kind: "person", id: "other-tab" }, writes: [...placeholders, ...writes] }
  const landed = await stack.post(doomRoutes.edit.path, { deck: opened.deck, edit }, opened.cookie)
  if (landed.json.ok !== true) throw new Error(JSON.stringify(landed.json))
}
