import type { DeckId, PhotoRecipe } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { paintWords, textRead } from "./agent-read.js"
import { colorWords } from "./color-words.js"
import type { DeckHost } from "./deck-host.js"
import { type Checked, type Holds, type Laid, checkedOf, scoped } from "./problems-answer.js"

type ReadNode = {
  readonly id: doom.NodeId
  readonly kind: string
  readonly name?: string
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
  readonly weight?: "Bold"
  readonly fill?: string
  readonly color?: string
  readonly photo?: PhotoRecipe
  readonly bound?: Readonly<Record<string, string>>
  readonly children: readonly doom.NodeId[]
}

type Photos = ReadonlyMap<string, PhotoRecipe>

const imagesOf = (node: doom.Node) =>
  (doom.propOf(node, "fills") ?? []).flatMap((paint) => (paint.kind === "image" ? [paint.asset] : []))

const boldAll = ({ spans }: doom.Text) => spans.length > 0 && spans.every(({ bold }) => bold === true)

const restingText = (text: doom.Text): doom.Text => ({
  ...text,
  spans: text.spans.map(({ bold: _bold, ...span }) => span),
})

function wordsOf(view: doom.Doom, text: doom.Text | undefined) {
  if (text === undefined) return {}
  const said = { text: textRead(text).words, textStyle: text.style }
  return doom.deckProduct(view) === "motion" && boldAll(text)
    ? { ...said, text: textRead(restingText(text)).words, weight: "Bold" as const }
    : said
}

function readNode(view: doom.Doom, node: doom.Node, boxes: Laid["boxes"], photos: Photos): ReadNode {
  const photo = imagesOf(node)
    .map((asset) => photos.get(asset))
    .findLast((recipe) => recipe !== undefined)
  const role = doom.propOf(node, "role")
  const name = doom.propOf(node, "name")
  const box = boxes?.get(node.id) ?? doom.propOf(node, "box")
  const text = doom.propOf(node, "text")
  const fill = paintWords(doom.propOf(node, "fills") ?? [])
  const color = text === undefined ? undefined : textRead(text).color
  const bound = doom.propOf(node, "bound")
  return {
    id: node.id,
    kind: doom.layerKind(node),
    ...(name === undefined ? {} : { name }),
    ...(role === undefined ? {} : { role }),
    parent: doom.parentOf(node)?.id,
    ...(box === undefined ? {} : { box: { x: box.x, y: box.y, w: box.w, h: box.h, rotation: box.rotation } }),
    ...wordsOf(view, text),
    ...(fill === "" ? {} : { fill }),
    ...(color === undefined ? {} : { color: colorWords(color) }),
    ...(bound === undefined ? {} : { bound }),
    ...(photo === undefined ? {} : { photo }),
    children: doom.childrenOf(view, node.id).map((child) => child.id),
  }
}

const nodesIn = (view: doom.Doom, node: doom.Node) => {
  const below = doom.descendantsOf(view, node.id)
  return node.type === "slide" ? below : [node, ...below]
}

export const imagesIn = (view: doom.Doom, node: doom.Node): readonly string[] => [
  ...new Set([node, ...nodesIn(view, node)].flatMap(imagesOf)),
]

export function readNodes(
  view: doom.Doom,
  node: doom.Node,
  boxes: Laid["boxes"],
  photos: Photos = new Map(),
): readonly ReadNode[] {
  return nodesIn(view, node).map((each) => readNode(view, each, boxes, photos))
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
