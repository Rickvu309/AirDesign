import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"
import { gunzipSync } from "node:zlib"
import type { Props } from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, sketchAt } from "../catalog/index.js"
import { deck } from "./laid-block.js"

type Hero = {
  readonly name: string
  readonly props: Props["origin"]["props"]
  readonly drag: string
  readonly view: string
  readonly print: string
}

const heroes: readonly Hero[] = JSON.parse(
  gunzipSync(readFileSync(path.join(import.meta.dirname, "fixtures", "studio-heroes.json.gz"))).toString("utf8"),
)

const hash = (bytes: Uint8ClampedArray | string) => createHash("sha256").update(bytes).digest("hex")
const room = { w: 1400, h: 800 }
const longest = 120_000

function drawn({ props }: Hero) {
  const origin = { block: "figure", props }
  const sketch = (rough: boolean) => {
    const bitmap = (sketchAt(origin, deck, { ...room, rough }) as { bitmap: { pixels: Uint8ClampedArray } }).bitmap
    return hash(bitmap.pixels)
  }
  const printed = JSON.stringify(block("figure", props, { ...deck, room: {} })).match(/data:image\/png;base64,[^"]+/g)
  return { drag: sketch(true), view: sketch(false), print: hash(printed?.join("") ?? "") }
}

export function drawsHeroesAsBefore(from: number, to: number) {
  for (const hero of heroes.slice(from, to))
    it(
      `draws the ${hero.name} hero's drag preview, view and print with the same bytes`,
      () => {
        const { drag, view, print } = hero
        expect(drawn(hero)).toEqual({ drag, view, print })
      },
      longest,
    )
}
