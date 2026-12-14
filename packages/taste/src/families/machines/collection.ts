import type { ShapeDef } from "../shapes/index.js"
import { aircraft } from "./aircraft.js"
import { consoles } from "./consoles.js"
import { lifting } from "./lifting.js"
import { mechs } from "./mechs.js"
import { parts } from "./parts.js"
import { vehicles } from "./vehicles.js"

export const shapes: Readonly<Record<string, ShapeDef>> = {
  ...mechs,
  ...vehicles,
  ...aircraft,
  ...lifting,
  ...parts,
  ...consoles,
}
