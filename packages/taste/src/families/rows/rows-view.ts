import type { Child, LayoutFrame } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import type { ZoneLink } from "../zones/index.js"
import { onPath, resolvedPath } from "../flows/index.js"

export const keySeparator = "; "

export function protocolKey(links: readonly ZoneLink[], bold = false) {
  const meanings = new Map<string, string>()
  for (const { over, protocolMeaning } of links) {
    const meaning = protocolMeaning?.trim()
    if (meaning) meanings.set(over.trim(), meaning)
  }
  const lines = [...meanings].map(([protocol, meaning]) => `${protocol}: ${meaning}`)
  return [...(bold ? ["Bold word: protocol"] : []), ...lines].join(keySeparator)
}

export function graphRoom(tall: number, heading: string, key: string, width: number, kit: Kit) {
  const gap = kit.number("{gap.related}")
  const keyed = key.trim() === "" ? 0 : gap + kit.labelSize(key, "caption", width).h
  return tall - kit.labelSize(`**${heading.trim()}**`, "body", width).h - gap - keyed
}

export function roomedGraph<G extends { readonly width: number }>(
  lay: (room: number | undefined) => G,
  { tall, heading, key, fill, least }: { tall: number; heading: string; key: string; fill: number; least: number },
  kit: Kit,
): G {
  if (tall <= 0) return lay(undefined)
  const wide = graphRoom(tall, heading, key, fill, kit)
  const first = lay(wide)
  const room = graphRoom(tall, heading, key, Math.max(first.width, least), kit)
  return room < wide ? lay(room) : first
}

export function litPath<L extends ZoneLink>(path: readonly string[], links: readonly L[]) {
  const ends = new Set(links.flatMap(({ from, to }) => [from.trim(), to.trim()]))
  const first = links[0]
  const named = resolvedPath(path, links)
  const absent = named.length > 0 && !named.some((name) => ends.has(name))
  const lights = onPath(absent && first !== undefined ? [first.from.trim(), first.to.trim()] : named)
  const lit = new Set(links.filter(lights).flatMap(({ from, to }) => [from.trim(), to.trim()]))
  return { lit, links: links.map((link) => (lights(link) ? { ...link, emphasised: true } : link)) }
}

export function sharedTechnology(parts: readonly { readonly technology: string }[]) {
  const told = new Set(parts.map(({ technology }) => technology.trim()))
  const [only] = told
  return parts.length > 1 && told.size === 1 && only !== undefined ? only : ""
}

const sentence = (words: string) => words.charAt(0).toUpperCase() + words.slice(1).toLowerCase()

export function kindAndTechnology(
  { type, technology }: { readonly type: string; readonly technology: string },
  hidden: ReadonlySet<string> = new Set(),
) {
  const kind = type.trim().toLowerCase()
  const shown = kind !== "" && !hidden.has(kind)
  return [shown ? sentence(type.trim()) : "", technology.trim()].filter(Boolean).join(", ")
}

export function chainOf<P extends { readonly name: string }>(
  parts: readonly P[],
  links: readonly { readonly from: string; readonly to: string }[],
): readonly P[] | undefined {
  const named = new Map(parts.map((part) => [part.name.trim(), part]))
  const edges = links.filter(({ from, to }) => named.has(from.trim()) && named.has(to.trim()))
  if (parts.length < 2 || edges.length !== parts.length - 1) return undefined
  const next = new Map<string, string[]>()
  for (const { from, to } of edges) {
    next.set(from.trim(), [...(next.get(from.trim()) ?? []), to.trim()])
    next.set(to.trim(), [...(next.get(to.trim()) ?? []), from.trim()])
  }
  if ([...named.keys()].some((name) => (next.get(name)?.length ?? 0) > 2 || !next.has(name))) return undefined
  const ends = [...named.keys()].filter((name) => next.get(name)!.length === 1)
  const start = ends.find((name) => edges.some(({ from }) => from.trim() === name)) ?? ends[0]
  if (start === undefined) return undefined
  const order = [start]
  while (order.length < parts.length) {
    const step = next.get(order.at(-1)!)!.find((name) => !order.includes(name))
    if (step === undefined) return undefined
    order.push(step)
  }
  return order.map((name) => named.get(name)!)
}

export function chainFirst<P extends { readonly name: string }>(
  parts: readonly P[],
  links: readonly { readonly from: string; readonly to: string }[],
): readonly P[] | undefined {
  const linked = parts.filter(({ name }) =>
    links.some(({ from, to }) => from.trim() === name.trim() || to.trim() === name.trim()),
  )
  const chain = chainOf(linked, links)
  return chain === undefined ? undefined : [...chain, ...parts.filter((part) => !linked.includes(part))]
}

export function oneRow<P extends { readonly name: string }>(
  parts: readonly P[],
  links: readonly { readonly from: string; readonly to: string }[],
  room: number,
): readonly P[] | undefined {
  if (parts.length > room) return undefined
  const chain = chainFirst(parts, links)
  if (chain !== undefined || parts.length === room) return chain
  const at = new Map(parts.map(({ name }, index) => [name.trim(), index]))
  const skips = links.some(({ from, to }) => {
    const [one, two] = [at.get(from.trim()), at.get(to.trim())]
    return one !== undefined && two !== undefined && Math.abs(one - two) !== 1
  })
  return skips ? undefined : parts
}

export function rowsView(
  {
    name,
    heading,
    headingSize,
    key = "",
    graph,
    width,
    regionWidth,
    height,
    gap,
    hug = false,
  }: {
    readonly name: string
    readonly heading: string
    readonly headingSize: "small" | "smaller"
    readonly key?: string
    readonly graph: Child
    readonly width: number
    readonly regionWidth: number
    readonly height: number
    readonly gap: number
    readonly hug?: boolean
  },
  kit: Kit,
): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      box: {
        x: 0,
        y: 0,
        w: Math.max(width, regionWidth),
        h: hug ? 0 : height,
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: hug ? { w: "fixed", h: "hug", minH: height } : { w: "fixed", h: "fixed" },
      layout: { mode: "column", gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-left" },
    },
    children: [
      kit.part(
        "header",
        { name: "Heading", text: heading, size: headingSize, align: "left" },
        { sizing: { w: "fill", h: "hug" } },
      ),
      graph,
      ...(key === undefined || key.trim() === ""
        ? []
        : [
            kit.part(
              "label",
              { name: "Protocols", text: key, size: "caption", align: "left", emphasis: "muted" },
              { sizing: { w: "fill", h: "hug" } },
            ),
          ]),
    ],
  }
}
