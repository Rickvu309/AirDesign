import type { Fixture } from "../../../../testing/fixture.js"
import { pumpScene } from "./pump.js"

export const figure = {
  fixtureVariants: {
    pump: {
      ...pumpScene,
      pins: [
        { on: "Lever", label: "Lever drives the piston rod" },
        { on: "Barrel", label: "Barrel" },
        { on: "Spout", label: "Spout" },
        { on: "Gauge", label: "Gauge reads the pressure" },
      ],
    },
  },
  sample: {
    pins: [
      { on: "Lead screw", label: "Lead screw drives the jaw" },
      { on: "Moving jaw", label: "Moving jaw" },
      { on: "Fixed jaw", label: "Fixed jaw" },
      { on: "Handle hub", label: "Handle turns the screw" },
      { on: "Guide rail 1", label: "Guide rail" },
    ],
  },
} satisfies Fixture
