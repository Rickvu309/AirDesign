import {
  type DeckValues,
  type ProductSize,
  resolveVariables,
  type Theme,
  themeVariables,
  type Variables,
} from "@airdesign/doom"

import { heldInBody, nearestPage } from "./formats/index.js"
import { raisedTheme } from "./styles.js"
import { variableLayersOf, variablesOf } from "./variables.js"

export type PageLook = {
  readonly scale: number
  readonly theme: Theme
  readonly size: ProductSize
  readonly variables: Variables
}

const measuredOnPage = [
  "layout.slide.w",
  "layout.slide.h",
  "layout.margin.side",
  "layout.region.title.y",
  "layout.region.body.y",
  "layout.region.body.w",
  "layout.region.body.h",
  "layout.region.source.y",
] as const

const looks = new WeakMap<Theme, Map<string, PageLook>>()

function madeLook(theme: Theme, size: ProductSize, values: DeckValues | undefined, scale: number): PageLook {
  const { format, grown } = nearestPage(size)
  const least = Math.ceil(format.text.smallest * grown) / scale
  const own = variablesOf(theme, size, values)
  const raised = raisedTheme(theme, least)
  const sizes = Object.entries(own).flatMap(([name, value]) =>
    (name.startsWith("size.") || name === "part.marker-number.step.digits") && typeof value === "number"
      ? [[name, Math.max(value, least)] as const]
      : [],
  )
  const styles = Object.entries(themeVariables(raised)).filter(([name]) => name.startsWith("text."))
  const page = Object.fromEntries(measuredOnPage.map((name) => [name, Number(own[name]) / scale]))
  const body = { w: page["layout.region.body.w"]!, h: page["layout.region.body.h"]! }
  const { variables } = resolveVariables([
    ...variableLayersOf(theme, size, values),
    Object.fromEntries([...sizes, ...styles]),
    { ...heldInBody(own, body), ...page },
  ])
  return { scale, theme: raised, size: { ...size, w: size.w / scale, h: size.h / scale }, variables }
}

export function pageLook(theme: Theme, size: ProductSize, values: DeckValues | undefined, scale: number): PageLook {
  let known = looks.get(theme)
  if (known === undefined) looks.set(theme, (known = new Map<string, PageLook>()))
  const key = JSON.stringify([size.w, size.h, size.product, scale, values ?? null])
  let look = known.get(key)
  if (look === undefined) known.set(key, (look = madeLook(theme, size, values, scale)))
  return look
}
