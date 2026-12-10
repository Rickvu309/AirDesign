import { type Child, drawBlock } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"

export function spreadEnds(arrow: ReturnType<Kit["part"]>, from: number | undefined, to: number | undefined): Child {
  const geometry = arrow.props?.geometry
  if (typeof geometry !== "object" || geometry.kind !== "line" || !("start" in geometry)) return arrow
  if (typeof geometry.start !== "object" || typeof geometry.end !== "object") return arrow
  return drawBlock({
    type: arrow.type,
    name: arrow.name,
    props: {
      ...arrow.props,
      geometry: {
        ...geometry,
        start: from === undefined ? geometry.start : { ...geometry.start, along: from },
        end: to === undefined ? geometry.end : { ...geometry.end, along: to },
      },
    },
  })
}
