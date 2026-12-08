import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const screenshot = {
  sample: {
    picture: samplePictures["airdesign-agent-at-work.png"],
    callouts: [{ text: "Agent at work", x: 0.511, y: 0.065 }],
    caption: "While you review slide 2, the editor shows that an agent is changing slide 3.",
  },
  parts: ["device-frame", "picture-mask", "callout", "leader-line"],
} satisfies Fixture
