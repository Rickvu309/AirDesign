import type { IconNode } from "./icon-nodes.js"

const knockout = 0xe0
const neutral = 0x14
const paints = new Set(["fill", "stroke", "stopColor"])
const shields = new Set(["mask", "clipPath"])

function knockedOut(color: string): boolean {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(color)
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color)
  const parts = short === null ? long?.slice(1) : short.slice(1).map((part) => part + part)
  const channels = parts?.map((part) => parseInt(part, 16)) ?? []
  return (
    channels.length === 3 &&
    Math.min(...channels) >= knockout &&
    Math.max(...channels) - Math.min(...channels) <= neutral
  )
}

const colored = (value: string): boolean => value.startsWith("#")

function packAttributes(
  attributes: Readonly<Record<string, unknown>>,
  scope: string,
  tint: string | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(attributes)) {
    if (name === "key") continue
    if (typeof value !== "string") out[name] = value
    else if (name === "id") out[name] = `${scope}${value}`
    else if (name === "href") out[name] = value.startsWith("#") ? `#${scope}${value.slice(1)}` : value
    else if (tint !== undefined && paints.has(name) && colored(value) && !knockedOut(value)) out[name] = tint
    else out[name] = value.replace(/url\(#([^)]+)\)/g, `url(#${scope}$1)`)
  }
  return out
}

export function packPaint(nodes: readonly IconNode[], scope: string, tint: string | undefined): readonly IconNode[] {
  const element = ([tag, attributes, children]: IconNode, shielded: boolean): IconNode => {
    const inside = shielded || shields.has(tag)
    const unfilled = tint !== undefined && shields.has(tag) && attributes["fill"] === undefined
    const painted = {
      ...packAttributes(attributes, scope, inside ? undefined : tint),
      ...(unfilled ? { fill: "#000" } : {}),
    }
    return children === undefined ? [tag, painted] : [tag, painted, children.map((child) => element(child, inside))]
  }
  return nodes.map((node) => element(node, false))
}
