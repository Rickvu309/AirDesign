import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const cardGrid = {
  sample: {
    cards: [
      {
        picture: samplePictures["ship-to-shore-crane.jpg"],
        title: "Ship-to-shore crane",
        line: "Lifts each box between the ship and the quay.",
      },
      {
        picture: samplePictures["straddle-carrier.jpg"],
        title: "Straddle carrier",
        line: "Carries the box from the quay to the stack.",
      },
      {
        picture: samplePictures["reach-stacker.jpg"],
        title: "Reach stacker",
        line: "Stacks the box up to five high in the yard.",
      },
      {
        picture: samplePictures["yard-tractor.jpg"],
        title: "Yard tractor",
        line: "Pulls the box from the stack to the gate.",
      },
    ],
  },
  parts: ["card", "picture-mask", "header", "caption", "tag"],
  deviations: {
    tag: "Each card gives one example with a title and a short line of explanation.",
  },
} satisfies Fixture
