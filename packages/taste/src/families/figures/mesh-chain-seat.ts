import { figureFacts } from "./facts.js"
import type { Piece } from "./mesh-chain-path.js"
import type { Pair } from "./mesh-math.js"
import { gearFacts } from "./mesh-gear.js"
import { pitchRadius } from "./mesh-sprocket.js"

export function seatedPins(pieces: readonly Piece[], pitch: number, even: boolean): readonly Pair[] | undefined {
  const groups: Pair[][] = []
  for (const piece of pieces) {
    if (piece.line) continue
    const teeth = Math.round((2 * Math.PI * piece.radius) / pitch)
    if (teeth < gearFacts.fewestTeeth) return undefined
    const step = (2 * Math.PI) / teeth
    const radius = pitchRadius(pitch, teeth)
    const first = Math.floor(piece.start / step + figureFacts.slack)
    const last = Math.ceil((piece.start + piece.sweep) / step - figureFacts.slack)
    groups.push(
      Array.from({ length: last - first + 1 }, (_, at): Pair => {
        const angle = (first + at) * step
        return [piece.center[0] + radius * Math.cos(angle), piece.center[1] + radius * Math.sin(angle)]
      }),
    )
  }
  if (groups.length === 0) return undefined
  const spans = groups.map((group, at) => {
    const from = group.at(-1)!
    const to = groups[(at + 1) % groups.length]![0]!
    const size = Math.hypot(to[0] - from[0], to[1] - from[1])
    return { from, to, size, links: Math.max(1, Math.round(size / pitch)) }
  })
  const total = groups.reduce((sum, group, at) => sum + group.length + spans[at]!.links - 1, 0)
  if (even && total % 2 === 1) {
    const stretch = (size: number, links: number) => Math.abs(size / links - pitch)
    const choices = spans.flatMap((span) =>
      [span.links - 1, span.links + 1].filter((links) => links >= 1).map((links) => ({ span, links })),
    )
    const best = choices.reduce((a, b) => (stretch(b.span.size, b.links) < stretch(a.span.size, a.links) ? b : a))
    best.span.links = best.links
  }
  return groups.flatMap((group, at) => {
    const { from, to, links } = spans[at]!
    const between = Array.from({ length: links - 1 }, (_, k): Pair => {
      const t = (k + 1) / links
      return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]
    })
    return [...group, ...between]
  })
}
