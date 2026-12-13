import { stars } from "./stars.js"
import { edges } from "./edges.js"
import { wood } from "./wood.js"
import { grasses } from "./grass.js"
import type { ShapeDef } from "../shapes/index.js"
import { leaves } from "./leaves.js"
import { trees } from "./trees.js"
import { plants } from "./plants.js"
import { land } from "./land.js"
export const shapes: Readonly<Record<string, ShapeDef>> = {
  ...leaves,
  ...grasses,
  ...wood,
  ...edges,
  ...stars,
  ...trees,
  ...plants,
  ...land,
}
