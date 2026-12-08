import type { Fixture } from "../../../../testing/fixture.js"
import { iconGridSample } from "./sample.js"

export const iconGrid = {
  sample: iconGridSample,
  parts: ["tile", "header", "caption"],
} satisfies Fixture
