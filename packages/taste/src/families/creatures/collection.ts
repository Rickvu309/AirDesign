import type { ShapeDef } from "../shapes/index.js"
import { cats } from "./cats.js"
import { dogs } from "./dogs.js"
import { birds } from "./birds.js"
import { water } from "./water.js"
import { small } from "./small.js"
import { uncanny } from "./uncanny.js"
import { machines } from "./machines.js"

export const shapes: Readonly<Record<string, ShapeDef>> = {
  ...cats,
  ...dogs,
  ...birds,
  ...water,
  ...small,
  ...uncanny,
  ...machines,
}
