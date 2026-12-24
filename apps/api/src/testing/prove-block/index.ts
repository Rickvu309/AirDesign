import { blockProving } from "@airdesign/taste/testing"
import { boundBox } from "./bound.js"
import { dataBox } from "./data.js"
import { inputBox } from "./input.js"
import { oldDecksBox } from "./old-decks.js"
import { type Box, decks, notRun, short } from "./shared.js"
import { sizesBox } from "./sizes.js"
import { stylesBox } from "./styles.js"

export type { Box } from "./shared.js"

export const boxNames = ["Input", "Sizes", "Styles", "Hard data", "Old decks", "Bound", "Views"] as const

export const blockNames = blockProving.names

async function timed(box: string, run: () => Box | Promise<Box>): Promise<Box> {
  const started = performance.now()
  let done: Box
  try {
    done = await run()
  } catch (error) {
    done = notRun(box, `could not run: ${short(String(error))}`)
  }
  return { ...done, seconds: Math.round((performance.now() - started) / 100) / 10 }
}

export async function proveBlock(
  name: string,
  views: (name: string) => Box | Promise<Box>,
  only?: string,
  onBox: (box: Box) => void = () => {},
): Promise<readonly Box[]> {
  const schema = blockProving.schemaOf(name)
  if (schema === undefined) throw new Error(`no block ${name}; pnpm prove --block all proves every block`)
  const deck = decks[0]!.deck
  const asked = (box: string) => only === undefined || only === box
  const ran = async (box: string, run: () => Box | Promise<Box>) => {
    const done = await timed(box, run)
    onBox(done)
    return done
  }
  const bound = asked("Bound") ? await ran("Bound", () => boundBox(name, schema, deck)) : undefined
  const runs: readonly (readonly [string, () => Box | Promise<Box>])[] = [
    ["Input", () => inputBox(name, schema, deck)],
    ["Sizes", () => sizesBox(name)],
    ["Styles", () => stylesBox(name)],
    ["Hard data", () => dataBox(name, schema, deck)],
    ["Old decks", () => oldDecksBox(name)],
    ["Bound", () => bound!],
    ["Views", () => views(name)],
  ]
  const done: Box[] = []
  for (const [box, run] of runs) if (asked(box)) done.push(box === "Bound" ? bound! : await ran(box, run))
  return done
}
