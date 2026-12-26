import type { Resolved, ResolvedPaint } from "@airdesign/doom"
import type { FlatShot } from "./shot.js"

export const iconId = (name: string, tint = ""): string => `${name} ${tint}`

const eachIn = (nodes: readonly Resolved[]): Resolved[] => nodes.flatMap((node) => [node, ...eachIn(node.children)])

export function imagesIn({ layers, ground, leaving }: FlatShot): ReadonlySet<string> {
  const paints: (ResolvedPaint | null | undefined)[] = [ground, leaving?.ground]
  for (const { fills, strokes } of eachIn(layers)) paints.push(...fills, ...strokes)
  return new Set(paints.flatMap((paint) => (paint?.kind === "image" ? [paint.asset] : [])))
}

export const iconsIn = ({ layers }: FlatShot): ReadonlySet<string> =>
  new Set(
    eachIn(layers).flatMap(({ geometry, strokes: [paint] }) =>
      geometry?.kind === "icon" ? [iconId(geometry.name, paint?.kind === "solid" ? paint.color : undefined)] : [],
    ),
  )
