import type { Resolved, ResolvedPaint } from "@airdesign/doom"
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

export function unwritable({ layers, motion }: FlatShot, { shaped }: Typeface): readonly string[] {
  const lost = new Set<string>()
  for (const { id, text } of eachIn(layers)) {
    const face = text?.lines[0]?.runs[0]?.face
    const said = (motion[id] ?? []).flatMap(({ keys }) =>
      keys.flatMap((key) => (key.text === undefined ? [] : [key.text])),
    )
    if (face === undefined) continue
    for (const words of said)
      for (const { id: glyph, cluster } of shaped(face, 1, words).glyphs)
        if (glyph === 0 && words[cluster]?.trim() !== "") lost.add(String.fromCodePoint(words.codePointAt(cluster)!))
  }
  return lost.size === 0 ? [] : [`no letters for ${[...lost].join(" ")}`]
}
