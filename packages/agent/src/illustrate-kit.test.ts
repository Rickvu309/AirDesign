import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import { canvas } from "./testing/draw-canvas.js"

const kits = {
  "illustrate-hands": {
    phoneHand: ["Palm", "Phone", "Thumb", "Fingers"],
    cupHand: ["Thumb", "Cup", "Fingers", "Back"],
    jugHand: ["Palm", "Jug", "Fingers", "Thumb"],
    pinchHand: ["Fan", "Palm", "Index", "Card", "Thumb"],
    openHand: ["Fingers", "Thumb", "Palm"],
  },
  "illustrate-people": {
    armHand: ["Hand", "Sleeve", "Cuff"],
    turnedHead: ["Neck", "Face", "Eyes", "Hair"],
    profile: ["Neck", "Face", "Ear", "Hair"],
    standing: ["Legs", "Torso", "Near arm", "Head"],
    leaning: ["Counter", "Torso", "Near arm", "Head"],
  },
  "illustrate-animals": {
    fox: ["Head", "Muzzle", "Nose", "Eyes"],
    cat: ["Head", "Muzzle", "Nose", "Eyes"],
  },
}

const drawings = Object.entries(kits).flatMap(([name, held]) =>
  Object.entries(held).map(([drawing, parts]) => ({ name, drawing, parts })),
)

it.each(drawings)("draws $drawing from $name whole, each part by name", async ({ name, drawing, parts }) => {
  const markdown = guide(name, "deck")!.markdown
  const code = [...markdown.matchAll(/```\n([\s\S]*?)```/g)].map(([, block]) => block).join("\n")
  const { run } = await canvas()
  const { ok, fields } = await run(`${code}\ndraw({ parent, svg: ${drawing} })`)
  expect(ok, JSON.stringify(fields)).toBe(true)
  const { left, parts: drawn } = fields.result as { left?: string[]; parts: Record<string, string> }
  expect(left).toBeUndefined()
  expect(Object.keys(drawn)).toEqual(expect.arrayContaining(parts))
})
