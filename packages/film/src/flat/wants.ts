import type { Resolved, ResolvedFace, ResolvedPaint } from "@airdesign/doom"
import type { Typeface } from "./type-pieces.js"
import type { FlatShot } from "./shot.js"

export const iconId = (name: string, tint = ""): string => `${name} ${tint}`

const eachIn = (nodes: readonly Resolved[]): Resolved[] => nodes.flatMap((node) => [node, ...eachIn(node.children)])

export function imagesIn({ layers, ground, leaving }: FlatShot): ReadonlySet<string> {
  const paints: (ResolvedPaint | FlatShot["ground"] | undefined)[] = [ground, leaving?.ground]
  for (const { fills, strokes } of eachIn(layers)) paints.push(...fills, ...strokes)
  return new Set(paints.flatMap((paint) => (paint?.kind === "image" ? [paint.asset] : [])))
}

export const iconsIn = ({ layers }: FlatShot): ReadonlySet<string> =>
  new Set(
    eachIn(layers).flatMap(({ geometry, strokes: [paint] }) =>
      geometry?.kind === "icon" ? [iconId(geometry.name, paint?.kind === "solid" ? paint.color : undefined)] : [],
    ),
  )

type Written = { readonly faces: readonly ResolvedFace[]; readonly words: string }

const runsOf = ({ text }: Resolved) =>
  (text?.lines ?? []).flatMap(({ runs }) =>
    runs.flatMap(({ face, text: words }) => (face === undefined ? [] : [{ faces: [face], words }])),
  )

function writtenLater({ motion }: FlatShot, layer: Resolved): readonly Written[] {
  const faces = [...new Set(runsOf(layer).flatMap((run) => run.faces))]
  if (faces.length === 0) return []
  return (motion[layer.id] ?? []).flatMap(({ keys }) =>
    keys.flatMap(({ text: words }) => (words === undefined ? [] : [{ faces, words }])),
  )
}

const signs = new Intl.Segmenter(undefined, { granularity: "grapheme" })

function lostIn({ shaped }: Typeface, written: readonly Written[]): readonly string[] {
  const lost = new Set<string>()
  for (const { faces, words } of written)
    for (const { segment } of signs.segment(words))
      if (segment.trim() !== "" && faces.every((face) => shaped(face, 1, segment).glyphs.some(({ id }) => id === 0)))
        lost.add(segment)
  return [...lost]
}

export function unwritable(shot: FlatShot, typeface: Typeface): readonly string[] {
  const lost = lostIn(
    typeface,
    eachIn(shot.layers).flatMap((layer) => writtenLater(shot, layer)),
  )
  return lost.length === 0 ? [] : [`no letters for ${lost.join(" ")}`]
}

export type Lost = { readonly layer: string; readonly signs: readonly string[]; readonly later?: true }
export const lostSigns = (shot: FlatShot, typeface: Typeface): readonly Lost[] =>
  eachIn(shot.layers).flatMap((layer) => {
    const now = lostIn(typeface, runsOf(layer))
    const later = lostIn(typeface, writtenLater(shot, layer)).filter((sign) => !now.includes(sign))
    return [
      ...(now.length === 0 ? [] : [{ layer: layer.id, signs: now }]),
      ...(later.length === 0 ? [] : [{ layer: layer.id, signs: later, later: true as const }]),
    ]
  })
