import { type Props, sameValue } from "@airdesign/doom"
import { propsAt, sketchAt } from "./catalog/index.js"
import { lit } from "./families/charts/index.js"
import { drawnCubes } from "./families/cubes/index.js"

type Deck = Parameters<typeof sketchAt>[1]
type Room = Parameters<typeof sketchAt>[2]

export function cubesDrawn(
  origin: Props["origin"],
  { values, ...plain }: Deck,
  room: Room,
): Props["origin"] | undefined {
  try {
    const given = propsAt(origin)
    const props = drawnCubes(given, (items) => lit("cubes", items, given.focus as string | null, "largest").focus)
    const drawn = { ...origin, props: props as Props["origin"]["props"] }
    const [owners, guests] = [sketchAt(origin, { ...plain, values }, room), sketchAt(drawn, plain, room)]
    return sameValue(owners, guests) ? drawn : undefined
  } catch {
    return undefined
  }
}
