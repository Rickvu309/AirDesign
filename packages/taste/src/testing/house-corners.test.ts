import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { looks, samplesOf, type Unit, unitDecks, units } from "./units.js"
import { BlockPropertyError } from "../tree/index.js"

const house = looks().filter(({ id }) => id.startsWith("house."))

const boxed = ({ geometry }: doom.Resolved) => geometry === null || geometry.kind === "rect"

const circle = ({ box, radius }: doom.Resolved) =>
  Math.abs(box.w - box.h) <= 1 && radius.every((corner) => corner * 2 >= Math.min(box.w, box.h) - 1)

function decksOf(unit: Unit, look: (typeof house)[number], sample: string | undefined): readonly doom.Doom[] {
  try {
    return unitDecks(unit, look, sample)
  } catch (error) {
    if (error instanceof BlockPropertyError) return []
    throw error
  }
}

function roundedBoxes(unit: Unit): readonly string[] {
  const found: string[] = []
  for (const look of house)
    for (const sample of samplesOf(unit))
      for (const fold of decksOf(unit, look, sample))
        for (const slide of doom.slidesOf(fold)) {
          const walk = (layer: doom.Resolved): void => {
            if (boxed(layer) && layer.radius.some((corner) => corner > 0) && !circle(layer)) {
              const name = doom.propOf(fold.nodes.get(layer.id as doom.NodeId), "name") ?? layer.id
              const where = `${look.id}${sample === undefined ? "" : `--${sample}`}`
              found.push(`${where}: ${name} radius ${layer.radius.join(",")}`)
            }
            layer.children.forEach(walk)
          }
          doom.resolveSlide(fold, slide.id, doom.measureWith({})).forEach(walk)
        }
  return found
}

it.each(units().map((unit) => [unit.id, unit] as const))(
  "%s draws every box square in House, and rounds only a circle",
  { timeout: 60_000 },
  (_, unit) => {
    expect(roundedBoxes(unit)).toEqual([])
  },
)
