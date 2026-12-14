import type { Kit } from "../../parts/index.js"
import { BlockPropertyError } from "../../tree/index.js"
import { grownKit, recovery } from "./stage-fill.js"
import { laidStages, type StageLayout, type StageLayoutInput } from "./stage-layout.js"

import { final } from "./stage-bytes.js"

export function stageLayout(given: StageLayoutInput, kit: Kit): StageLayout {
  if (kit.number("{sizing.stageService.strict}") > 0) return roomed(given, kit)
  let first: unknown
  const levels = recovery(kit)
  for (const level of [
    kit,
    levels[1]!,
    levels.find((level) => level.number("{sizing.stageService.loops}") > 0)!,
    levels.at(-2)!,
    levels.at(-1)!,
  ]) {
    try {
      return roomed(given, level)
    } catch (error) {
      if (!(error instanceof BlockPropertyError) || final.has(error)) throw error
      first ??= error
    }
  }
  throw first
}

function roomed(given: StageLayoutInput, kit: Kit): StageLayout {
  const input = {
    ...given,
    ...(kit.number("{sizing.stageService.besideOnly}") > 0 ? { beside: true } : {}),
    ...(kit.number("{sizing.stageService.loops}") > 0 ? { gutterReturns: false } : {}),
  }
  const room =
    input.height ??
    kit.number("{layout.region.body.h}") -
      Math.ceil(kit.labelSize(input.title ?? "Ag", "heading", input.width ?? kit.number("{layout.region.body.w}")).h) -
      kit.number("{space.200}") -
      kit.number("{space.100}")
  const laid = laidStages(input, kit)
  const grown = kit.number("{sizing.stageService.grown}") > 0
  const strict = kit.number("{sizing.stageService.strict}") > 0
  const tall = (layout: StageLayout) =>
    strict && layout.child.props.box.h > room ? input.refuse("box", "these stages need more height") : layout
  if (input.beside === true || grown || laid.child.props.box.h <= room) return tall(laid)
  const hopeless = laid.child.props.box.h > 2 * room
  if (!hopeless && given.gutterReturns === false) {
    const returned = laidStages({ ...input, gutterReturns: true }, kit)
    if (returned.child.props.box.h <= room) return returned
  }
  const small = hopeless
    ? laid
    : laidStages(
        input,
        grownKit(kit, kit.number("{sizing.stageService.fill.least}"), 0, 0, {
          "{sizing.stageService.denseRows}": 1,
          "{sizing.stageService.small}": 1,
        }),
      )
  if (small.child.props.box.h <= room) return small
  try {
    return input.refuse(
      "elements",
      `these stages need ${String(Math.ceil(small.child.props.box.h - room))} px more height: use fewer parts or shorter words`,
    )
  } catch (error) {
    if (error instanceof Error && small.child.props.box.h > 2 * room) final.add(error)
    throw error
  }
}
