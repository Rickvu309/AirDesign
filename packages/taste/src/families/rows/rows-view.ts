import type { Child, LayoutFrame } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import type { ZoneLink } from "../zones/index.js"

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

export const keyLines = (marks: string, protocols: string) => [marks, protocols].filter(Boolean).join("\n")

export const wholeEntries = (entries: readonly string[]) =>
  entries.map((entry) => entry.replaceAll(" ", "\u00a0")).join(keySeparator)

export function fittingKey(options: readonly string[], width: number, kit: Kit) {
  return options.find((option) => kit.labelSize(option, "caption").w <= width) ?? options.at(-1)!
}

export function rowsView(
  {
    name,
    heading,
    headingSize,
    key,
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
    readonly key: string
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
      layout: { mode: "column", gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
    },
    children: [
      kit.part(
        "header",
        { name: "Heading", text: heading, size: headingSize, align: "center" },
        { sizing: { w: "fill", h: "hug" } },
      ),
      graph,
      kit.part(
        "label",
        { name: "Key", text: key, size: "caption", align: "center" },
        { sizing: { w: "fill", h: "hug" } },
      ),
    ],
  }
}
