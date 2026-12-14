import type { Kit } from "../../../parts/index.js"
import { columnFrame } from "../../../tree/index.js"
import { bodyFrame } from "../../../families/services/index.js"
import { type Zone, type ZoneLink, type ZonePart, type ZoneStep, zoneLayout } from "../../../families/zones/index.js"
import { refusal } from "../../../families/flows/index.js"

const refuse = refusal("dynamic-view")

type Slide = {
  readonly parts: readonly ZonePart[]
  readonly zones: readonly Zone[]
  readonly links: readonly ZoneLink[]
  readonly steps: readonly ZoneStep[]
  readonly scope: string
  readonly title: string
  readonly caption: string
  readonly limits: { readonly most: number; readonly across: number }
}

export function dynamicSlide({ parts, zones, links, steps, scope, title, caption, limits }: Slide, kit: Kit) {
  const told = (from: string, to: string) =>
    steps.flatMap((step, at) =>
      step.from.trim() === from.trim() && step.to.trim() === to.trim()
        ? [`${String(at + 1)}  ${step.does.trim()}`]
        : [],
    )
  const local = (name: string) => told(name, name)
  const numbered = links.map((link) => {
    const words = told(link.from, link.to)
    return words.length === 0 ? link : { ...link, says: words.join(", ") }
  })
  const lit = links.filter(({ from, to }) =>
    steps.some((step) => step.from.trim() === from.trim() && step.to.trim() === to.trim()),
  )
  const drawn = parts.map((part) => {
    const kind = part.type.trim().toLowerCase() === scope ? "" : part.type.trim()
    const checks = local(part.name)
    return {
      ...part,
      type: "",
      technology: [kind, part.technology.trim()].filter(Boolean).join(", "),
      does: [part.does.trim(), ...checks].filter(Boolean).join(", "),
    }
  })
  const { child } = zoneLayout(
    {
      parts: drawn,
      zones,
      links: numbered,
      limits,
      growth: kit.number("{sizing.dynamicView.growth}"),
      routing: "lanes",
      fields: true,
      hops: lit,
      shaded: [...new Set(lit.flatMap(({ from, to }) => [from.trim(), to.trim()]))],
      needsOver: false,
      refuse,
    },
    kit,
  )
  return bodyFrame("Dynamic view", [
    columnFrame("Heading", { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" }, [
      ...(title.trim() === "" ? [] : [kit.part("header", { name: "Finding", text: title, size: "small" })]),
      kit.part("label", { name: "Scope", text: caption, size: "caption", emphasis: "muted" }),
    ]),
    child,
  ])
}
