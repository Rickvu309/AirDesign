import { stars } from "./stars.js"
import { edges } from "./edges.js"
import { wood } from "./wood.js"
import { grasses } from "./grass.js"
import type { ShapeDef } from "../shapes/index.js"
import { leaves } from "./leaves.js"
export const shapes: Readonly<Record<string, ShapeDef>> = { ...leaves, ...grasses, ...wood, ...edges, ...stars }
