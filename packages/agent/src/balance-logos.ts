import { type DeckId, readStoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { balancedLogos } from "@airdesign/taste"

import type { DeckHost } from "./deck-host.js"
import { pictureSizes } from "./named-image.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Logo = { readonly node: doom.Node; readonly picture: doom.Node; readonly inset: number }

type Balanced = readonly { readonly target: doom.NodeId; readonly box: Box }[]
type Unbalanced = { readonly node: doom.NodeId; readonly note: string }

const isPicture = (node: doom.Node | undefined): node is doom.Node =>
  node?.type === "shape" && (doom.propOf(node, "fills") ?? []).some((paint) => paint.kind === "image")

const assetOf = (picture: doom.Node) =>
  (doom.propOf(picture, "fills") ?? []).flatMap((paint) => (paint.kind === "image" ? [paint.asset] : []))[0]!

function logoOf(view: doom.Doom, node: doom.Node): Logo | undefined {
  const inside = node.type === "frame" ? doom.childrenOf(view, node.id) : []
  const picture = isPicture(node) ? node : inside.length === 1 && isPicture(inside[0]) ? inside[0] : undefined
  return picture === undefined
    ? undefined
    : { node, picture, inset: picture === node ? 0 : (doom.propOf(picture, "box")?.x ?? 0) }
}

export async function knowPictures(
  host: DeckHost,
  deck: DeckId,
  view: doom.Doom,
  nodes: readonly doom.Node[],
  pictures: Map<string, doom.Natural>,
): Promise<void> {
  const unknown = [...new Set(nodes.flatMap((node) => logoOf(view, node)?.picture ?? []).map(assetOf))].filter(
    (asset) => !pictures.has(asset) && readStoredPicture(asset) !== undefined,
  )
  const found = unknown.length === 0 ? undefined : await host.images?.(deck, unknown)
  if (found !== undefined) for (const [asset, size] of pictureSizes(found)) pictures.set(asset, size)
}

export function balancedBoxes(
  view: doom.Doom,
  nodes: readonly doom.Node[],
  pictures: ReadonlyMap<string, doom.Natural>,
): Balanced | Unbalanced {
  const logos: Logo[] = []
  const cells = []
  for (const node of nodes) {
    const logo = logoOf(view, node)
    if (logo === undefined) return { node: node.id, note: `${node.id} is not a picture. balance takes pictures.` }
    const natural = pictures.get(assetOf(logo.picture))
    const box = doom.propOf(node, "box")
    if (natural === undefined || box === undefined)
      return { node: node.id, note: `The size of ${node.id}'s picture is not known.` }
    const { inset } = logo
    logos.push(logo)
    cells.push({
      ratio: natural.width / natural.height,
      cell: { x: box.x + inset, y: box.y + inset, w: box.w - 2 * inset, h: box.h - 2 * inset },
    })
  }
  const boxes = balancedLogos(cells)
  return logos.flatMap(({ node, picture, inset }, at) => {
    const { x, y, w, h } = boxes[at]!
    return inset === 0
      ? [{ target: node.id, box: { x, y, w, h } }]
      : [
          { target: node.id, box: { x: x - inset, y: y - inset, w: w + 2 * inset, h: h + 2 * inset } },
          { target: picture.id, box: { x: inset, y: inset, w, h } },
        ]
  })
}
