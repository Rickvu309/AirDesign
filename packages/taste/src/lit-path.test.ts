import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blockDefinitions } from "./catalog/index.js"
import { formats, style } from "./index.js"

type Props = Record<string, unknown>

const { theme } = style("consulting")!
const size = formats[0]!.size
const blocks = [
  "component-view",
  "container-view",
  "microservices-map",
  "system-landscape",
  "auth-flow",
  "data-flow",
  "threat-model",
]
const linkFields = ["links", "childLinks", "steps"]

const defaults = (name: string): Props =>
  structuredClone(
    Object.fromEntries(
      Object.entries(blockDefinitions.get(name)!.props).map(([key, { default: value }]) => [key, value]),
    ),
  )

const renamed = (value: unknown, from: string, to: string): unknown =>
  typeof value === "string"
    ? value === from
      ? to
      : value
    : Array.isArray(value)
      ? value.map((each) => renamed(each, from, to))
      : typeof value === "object" && value !== null
        ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, renamed(each, from, to)]))
        : value

const litLines = (name: string, props: Props) => {
  const { doom: fold } = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block(name, props, { theme, size })] }],
  })
  return [...fold.nodes.values()]
    .filter((node) => doom.propOf(node, "geometry")?.kind === "line" && (doom.propOf(node, "stroke")?.weight ?? 0) >= 5)
    .map((node) => doom.propOf(node, "name") ?? "")
    .sort()
}

describe("what a diagram lights", () => {
  it.each(blocks)("%s lights its default path", (name) => {
    expect(litLines(name, defaults(name)).length).toBeGreaterThan(0)
  })

  it.each(blocks)("%s lights nothing for an empty path", (name) => {
    expect(litLines(name, { ...defaults(name), path: [] })).toEqual([])
  })

  it.each(blocks)("%s keeps the same lines lit when a part on the path is renamed", (name) => {
    const props = defaults(name)
    const path = props.path as readonly string[]
    const part = path.at(-1)!
    const again = { ...(renamed({ ...props, path: [] }, part, `${part} two`) as Props), path }
    expect(litLines(name, again)).toEqual(litLines(name, props).map((line) => line.replaceAll(part, `${part} two`)))
  })

  it.each(blocks)("%s keeps the same lines lit when its links are reordered", (name) => {
    const props = defaults(name)
    const field = linkFields.find((key) => key !== "steps" && Array.isArray(props[key]))
    if (field === undefined) return
    expect(litLines(name, { ...props, [field]: [...(props[field] as unknown[])].reverse() })).toEqual(
      litLines(name, props),
    )
  })
})
