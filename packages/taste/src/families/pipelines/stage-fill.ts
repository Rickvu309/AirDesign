import type { Kit } from "../../parts/index.js"

const grown = new Set([
  "{sizing.stageService.tile}",
  "{sizing.stageService.tile.compact}",
  "{sizing.stageService.rowGap}",
])

export function grownKit(
  kit: Kit,
  scale: number,
  roomy: number,
  mark = 1,
  set: Readonly<Record<string, number>> = {},
): Kit {
  return {
    ...kit,
    number: (reference) =>
      reference in set
        ? set[reference]!
        : reference === "{sizing.stageService.roomy}"
          ? roomy
          : reference === "{sizing.stageService.grown}"
            ? mark
            : reference === "{sizing.stageService.strict}"
              ? 1
              : grown.has(reference)
                ? Math.round(kit.number(reference) * scale)
                : kit.number(reference),
  }
}

export function recovery(kit: Kit): readonly Kit[] {
  const less = kit.number("{sizing.stageService.fill.less}")
  const terse = { "{sizing.stageService.terse}": 1 }
  const narrow = { "{sizing.stageService.share}": kit.number("{sizing.stageService.narrow}") }
  const loops = { "{sizing.stageService.loops}": 1 }
  return [
    grownKit(kit, 1, 0, 0),
    grownKit(kit, 1, 0, 0, terse),
    grownKit(kit, less, 0, 1, terse),
    grownKit(kit, 1, 0, 1, { ...terse, ...narrow }),
    grownKit(kit, 1, 0, 1, { ...terse, ...loops }),
    grownKit(kit, 1, 0, 1, { ...terse, ...loops, "{sizing.stageService.denseRows}": 1 }),
    grownKit(kit, kit.number("{sizing.stageService.fill.least}"), 0, 1, {
      ...terse,
      "{sizing.stageService.share}":
        (kit.number("{sizing.stageService.share}") + kit.number("{sizing.stageService.narrow}")) / 2,
      "{sizing.stageService.denseRows}": 1,
      "{sizing.stageService.small}": 1,
    }),
    grownKit(kit, 1, 0, 0, { ...terse, "{sizing.stageService.untold}": 1 }),
  ]
}

export function stageFills(
  kit: Kit,
  elements: readonly { readonly layer: string; readonly lane?: string | undefined }[],
  links: readonly { readonly says?: string; readonly over?: string }[] = [],
  props: Readonly<Record<string, unknown>> = {},
): readonly Kit[] {
  const body = kit.number("{layout.region.body.w}")
  const most = body * kit.number("{sizing.stageLayout.labelLines}")
  const long = (text: string) =>
    kit.labelSize(text).w > most || text.split(/\s+/u).some((word) => kit.labelSize(word).w > body / 2)
  if (Object.values(props).some((value) => typeof value === "string" && long(value))) return []
  if (links.some(({ says = "", over = "" }) => long(says) || long(over))) return []
  const stages = new Set(elements.map(({ layer }) => layer.trim())).size
  const column = (body * kit.number("{sizing.stageService.share}")) / Math.max(1, stages)
  const wide = (text: string) => long(text) || text.split(/\s+/u).some((word) => kit.labelSize(word).w > column)
  if (
    elements.some((part) =>
      ["technology", "does", "name", "type"].some((key) => wide(String(Reflect.get(part, key) ?? ""))),
    )
  )
    return []
  const cells = elements.map(({ layer, lane }) => `${layer.trim()}\u0000${lane?.trim() ?? ""}`)
  const deepest = Math.max(0, ...cells.map((cell) => cells.filter((each) => each === cell).length))
  const crowded =
    stages >= kit.number("{sizing.stageService.untoldStages}") &&
    deepest >= kit.number("{sizing.stageService.denseRows}") &&
    kit.number("{sizing.stageService.untoldFirst}") > 0
  if (crowded) return recovery(kit).slice(-1)
  const chosen =
    deepest <= 1
      ? [grownKit(kit, kit.number("{sizing.stageService.fill.more}"), 1)]
      : deepest === 2 && stages <= kit.number("{sizing.stageService.roomyStages}")
        ? [grownKit(kit, 1, 1)]
        : deepest === 2
          ? [grownKit(kit, kit.number("{sizing.stageService.fill.some}"), 0)]
          : []
  return [...chosen, ...recovery(kit)]
}
