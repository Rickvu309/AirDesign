import { type Child, drawBlock } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import type { Channel } from "./zone-links.js"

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

export function lineInLanes(
  arrow: ReturnType<Kit["part"]>,
  channels: readonly Channel[],
  { dashed = false, along }: { readonly dashed?: boolean; readonly along?: number } = {},
): Child {
  const geometry = arrow.props?.geometry
  const stroke = arrow.props?.stroke
  if (typeof geometry !== "object" || geometry.kind !== "line" || !("start" in geometry) || typeof stroke !== "object")
    throw new Error("A zone link needs line geometry")
  return drawBlock({
    type: arrow.type,
    name: arrow.name,
    props: {
      ...arrow.props,
      geometry: {
        ...geometry,
        channels,
        ...(along === undefined || typeof geometry.start !== "object" || typeof geometry.end !== "object"
          ? {}
          : { start: { ...geometry.start, along }, end: { ...geometry.end, along } }),
      },
      ...(dashed ? { stroke: { ...stroke, dash: "dash" } } : {}),
    },
  })
}
