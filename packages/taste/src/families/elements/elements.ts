import { fire } from "./fire.js"
import { air } from "./air.js"
import { water } from "./water.js"
import type { ShapeDef } from "../shapes/index.js"
export const shapes: Readonly<Record<string, ShapeDef>> = { ...water, ...air, ...fire }
