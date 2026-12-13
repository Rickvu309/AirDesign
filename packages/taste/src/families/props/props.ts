import type { ShapeDef } from "../shapes/index.js"
import { bags } from "./bags.js"
import { blades } from "./blades.js"
import { devices } from "./devices.js"
import { gifts } from "./gifts.js"
import { lanterns } from "./lantern.js"
import { paper } from "./paper.js"
import { school } from "./school.js"
import { street } from "./street.js"
import { table } from "./table.js"
import { umbrellas } from "./umbrellas.js"
import { vehicles } from "./vehicles.js"

export const shapes: Readonly<Record<string, ShapeDef>> = {
  ...blades,
  ...umbrellas,
  ...table,
  ...bags,
  ...gifts,
  ...lanterns,
  ...paper,
  ...devices,
  ...vehicles,
  ...street,
  ...school,
}
