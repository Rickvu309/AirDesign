import type { Props } from "@airdesign/doom"
import { propsAt } from "./catalog/index.js"
import { lit } from "./families/charts/index.js"
import { drawnCubes } from "./families/cubes/index.js"

export function cubesDrawn(origin: Props["origin"]): Props["origin"] | undefined {
  try {
    const given = propsAt(origin)
    const props = drawnCubes(given, (items) => lit("cubes", items, given.focus as string | null, "largest").focus)
    return { ...origin, props: props as Props["origin"]["props"] }
  } catch {
    return undefined
  }
}
