import * as doom from "@airdesign/doom"

import { block } from "../catalog/index.js"
import { problemRules } from "../problem-rules.js"
import { looks } from "./drawn-part.js"

const estimate = doom.measureWith({})

export function withoutIcons(props: unknown): unknown {
  if (Array.isArray(props)) return props.map(withoutIcons)
  if (typeof props !== "object" || props === null) return props
  return Object.fromEntries(
    Object.entries(props).map(([key, value]) => [key, key === "icon" ? "" : withoutIcons(value)]),
  )
}

export function problemsWithoutIcons(name: string, props: object): readonly string[] {
  return looks.flatMap(({ label, theme, format }) => {
    const tree = block(name, withoutIcons(props), { theme, size: format.size })
    const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [tree] }] })
    const icons = [...grown.doom.nodes.values()].filter((node) => doom.propOf(node, "geometry")?.kind === "icon")
    const problems = doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules)
    return [
      ...icons.map((node) => `${label}: ${doom.propOf(node, "name") ?? node.id} still draws an icon`),
      ...problems.map((problem) => `${label}: ${problem.code} at ${problem.node}`),
    ]
  })
}
