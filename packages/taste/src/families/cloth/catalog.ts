import { textures } from "./textures.js"
import { edges } from "./edges.js"
import { fastenings } from "./fastenings.js"
import { seams } from "./seams.js"
import { folds } from "./folds.js"
import type { ShapeDef } from "../shapes/index.js"
export const shapes: Readonly<Record<string, ShapeDef>> = { ...folds, ...seams, ...fastenings, ...edges, ...textures }
