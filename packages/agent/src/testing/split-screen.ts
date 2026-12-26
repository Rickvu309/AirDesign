import { storedPicture } from "@airdesign/catalog"

import type { SplitPart } from "../deck-host.js"

const white = [255, 255, 255] as const
const ink = [23, 28, 38] as const
const words = { family: "Inter", tracking: 0, ascent: 0.96875, descent: 0.2412109375, kind: "words" } as const
const shape = { kind: "shape", edge: null, shade: null } as const
const icon = {
  kind: "picture",
  colour: ink,
  sheet: storedPicture("e5".repeat(32)),
} as const

export const splitScreen: readonly SplitPart[] = [
  {
    ...shape,
    id: 0,
    parent: -1,
    name: "Page",
    role: "box",
    box: { x: 0, y: 0, w: 1200, h: 800 },
    radius: [0, 0, 0, 0],
    fill: { kind: "flat", rgb: [247, 248, 250] },
  },
  {
    ...shape,
    id: 1,
    parent: 0,
    name: "Card Orders today",
    role: "card",
    box: { x: 100, y: 100, w: 600, h: 300 },
    radius: [12, 12, 12, 12],
    fill: { kind: "flat", rgb: white },
    edge: { rgb: [227, 230, 235], thick: 1, dashed: false },
    shade: { rgb: [0, 0, 0], strength: 0.1, blur: 10, down: 4 },
  },
  {
    ...shape,
    id: 2,
    parent: 1,
    name: "Button New order",
    role: "button",
    box: { x: 500, y: 330, w: 160, h: 40 },
    radius: [8, 8, 8, 8],
    fill: { kind: "flat", rgb: [35, 71, 197] },
  },
  {
    ...words,
    id: 3,
    parent: 1,
    name: "Orders today",
    text: "Orders today",
    box: { x: 130, y: 130, w: 150, h: 20 },
    weight: 600,
    size: 24,
    pitch: 28.8,
    baseline: 150,
    color: ink,
  },
  {
    ...words,
    id: 4,
    parent: 2,
    name: "New order",
    text: "New order",
    box: { x: 545, y: 343, w: 70, h: 12 },
    weight: 500,
    size: 14,
    pitch: 16.8,
    baseline: 355,
    color: white,
  },
  {
    ...icon,
    id: 5,
    parent: 1,
    name: "Icon Orders today",
    role: "icon",
    box: { x: 640, y: 130, w: 20, h: 20 },
    crop: { x: 0, y: 0, w: 0.25, h: 0.5 },
  },
  {
    ...icon,
    id: 6,
    parent: 0,
    name: "Words",
    role: "words",
    text: "Lch hn",
    unsure: true,
    box: { x: 100, y: 500, w: 90, h: 20 },
    crop: { x: 0.25, y: 0, w: 0.5, h: 0.5 },
  },
]
