import { type Child, drawBlock } from "../../tree/index.js"
import type { ZoneLink } from "./zone-links.js"

const failedInk = "{opacity.zoneService.failed}"
const litWeight = "{stroke.zoneService.route}"

export function routeLook(line: Child, lit: boolean, failed = false): Child {
  if (line.type !== "shape" || !("props" in line) || line.props === undefined) return line
  const { text, stroke, strokes } = line.props
  const ink = lit ? "accent1" : "text2"
  const spans =
    typeof text === "object"
      ? (() => {
          const split = text.chars.indexOf("\n")
          const first = split < 0 ? text.chars.length : split
          return [
            { end: first, bold: lit, color: { var: ink } },
            ...(split < 0 ? [] : [{ end: text.chars.length, color: { var: "text2" } }]),
          ]
        })()
      : undefined
  return drawBlock({
    type: line.type,
    name: line.name,
    props: {
      ...line.props,
      ...(Array.isArray(strokes)
        ? {
            strokes: strokes.map((paint) => ({
              ...paint,
              color: { var: ink },
              ...(failed ? { opacity: failedInk } : {}),
            })),
          }
        : {}),
      ...(lit && typeof stroke === "object" ? { stroke: { ...stroke, weight: litWeight } } : {}),
      ...(failed && typeof stroke === "object" ? { stroke: { ...stroke, dash: "dash" } } : {}),
      ...(typeof text === "object" && spans !== undefined ? { text: { ...text, spans } } : {}),
    },
  } as Parameters<typeof drawBlock>[0])
}

export function litLines(
  lines: readonly Child[],
  {
    links,
    path,
    offline,
    keyFor,
    hops = [],
  }: {
    readonly links: readonly ZoneLink[]
    readonly path: readonly string[]
    readonly hops?: readonly { readonly from: string; readonly to: string }[]
    readonly offline: readonly string[]
    readonly keyFor: (name: string) => string
  },
): readonly Child[] {
  const named = ({ from, to }: { readonly from: string; readonly to: string }) => `${keyFor(from)} to ${keyFor(to)}`
  const downed = new Set(
    links.filter(({ from, to }) => offline.includes(from.trim()) || offline.includes(to.trim())).map(named),
  )
  const lit = new Set([...path.slice(1).map((to, at) => named({ from: path[at]!, to })), ...hops.map(named)])
  const lineOf = (name: string) => name.replace(/ label$/, "")
  return lines.map((line) => routeLook(line, lit.has(lineOf(line.name)), downed.has(lineOf(line.name))))
}
