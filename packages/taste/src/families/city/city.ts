import { hardware } from "./hardware.js"
import { street } from "./street.js"
import { panes } from "./panes.js"
import { weather } from "./weather.js"
import type { ShapeDef } from "../shapes/index.js"
import { masonry } from "./masonry.js"

export const shapes: Readonly<Record<string, ShapeDef>> = { ...masonry, ...weather, ...panes, ...street, ...hardware }
