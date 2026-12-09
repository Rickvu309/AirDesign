import type { Fixture } from "../../../../testing/fixture.js"
import { pumpScene } from "./pump.js"

export const figure = {
  fixtureVariants: { pump: pumpScene },
} satisfies Fixture
