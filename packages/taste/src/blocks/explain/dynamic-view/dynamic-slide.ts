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
  const same = (one: string, two: string) => one.trim() === two.trim()
  const local = (name: string) =>
    steps.flatMap((step, at) =>
      same(step.from, name) && same(step.to, name) ? [`${String(at + 1)}  ${step.does.trim()}`] : [],
    )
  const walk = steps.flatMap(({ from, to, does }, at) => {
    const link = links.find((each) => same(each.from, from) && same(each.to, to))
    return link === undefined || same(from, to)
      ? []
      : [{ from: from.trim(), to: to.trim(), number: at + 1, action: does.trim(), protocol: link.over.trim() }]
  })
  const lit = links.filter(({ from, to }) => walk.some((step) => same(step.from, from) && same(step.to, to)))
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
      links,
      limits,
      growth: kit.number("{sizing.dynamicView.growth}"),
      routing: "lanes",
      fields: true,
      hops: lit,
      steps: walk,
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
