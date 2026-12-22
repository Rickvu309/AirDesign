import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { paintWords, textRead } from "./agent-read.js"
import { colorWords } from "./color-words.js"
import type { DeckHost } from "./deck-host.js"
import { type Checked, type Holds, type Laid, checkedOf, scoped } from "./problems-answer.js"

type ReadNode = {
  readonly id: doom.NodeId
  readonly kind: string
  readonly role?: string
  readonly parent: doom.NodeId | undefined
  readonly box?: {
    readonly x: number
    readonly y: number
    readonly w: number
    readonly h: number
    readonly rotation: number
  }
  readonly text?: string
  readonly textStyle?: string
  readonly fill?: string
  readonly color?: string
  readonly bound?: Readonly<Record<string, string>>
  readonly children: readonly doom.NodeId[]
}

function readNode(view: doom.Doom, node: doom.Node, boxes: Laid["boxes"]): ReadNode {
  const role = doom.propOf(node, "role")
  const box = boxes?.get(node.id) ?? doom.propOf(node, "box")
  const text = doom.propOf(node, "text")
  const fill = paintWords(doom.propOf(node, "fills") ?? [])
  const read = text === undefined ? undefined : { ...textRead(text), style: text.style }
  const color = read?.color
  const bound = doom.propOf(node, "bound")
  return {
    id: node.id,
    kind: doom.layerKind(node),
    ...(role === undefined ? {} : { role }),
    parent: doom.parentOf(node)?.id,
    ...(box === undefined ? {} : { box: { x: box.x, y: box.y, w: box.w, h: box.h, rotation: box.rotation } }),
    ...(read === undefined ? {} : { text: read.words, textStyle: read.style }),
    ...(fill === "" ? {} : { fill }),
    ...(color === undefined ? {} : { color: colorWords(color) }),
    ...(bound === undefined ? {} : { bound }),
    children: doom.childrenOf(view, node.id).map((child) => child.id),
  }
}

export function readNodes(view: doom.Doom, node: doom.Node, boxes: Laid["boxes"]): readonly ReadNode[] {
  const below = doom.descendantsOf(view, node.id)
  return (node.type === "slide" ? below : [node, ...below]).map((each) => readNode(view, each, boxes))
}

const laidViews = new WeakMap<object, { readonly view: doom.Doom; readonly laid: Map<string, Promise<Checked>> }>()

export async function laidOnce(
  run: object,
  host: DeckHost,
  deck: DeckId,
  view: doom.Doom,
  slides: readonly doom.NodeId[],
  holds?: Holds,
): Promise<Laid> {
  const held = laidViews.get(run)
  const cache = held?.view === view ? held.laid : new Map<string, Promise<Checked>>()
  if (held?.view !== view) laidViews.set(run, { view, laid: cache })
  const key = slides.join(" ")
  const checked = cache.get(key) ?? checkedOf(host, deck, view, () => slides)
  cache.set(key, checked)
  return scoped(view, await checked, holds)
}
