import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const quoteWall = {
  sample: {
    title: "Training taught the Artemis II crew to work as a team",
    quotes: [
      {
        words: "I’ve taken so much from Christina, Victor, and Jeremy.",
        person: "Reid Wiseman",
        role: "Commander",
        picture: samplePictures["artemis-ii-wiseman.jpg"],
      },
      {
        words: "You need your crewmates, you need your team on the ground",
        person: "Christina Koch",
        role: "Mission specialist",
        picture: samplePictures["artemis-ii-koch.jpg"],
      },
      {
        words: "I think every debrief, we learn something.",
        person: "Victor Glover",
        role: "Pilot",
        picture: samplePictures["artemis-ii-glover.jpg"],
      },
      {
        words: "If you work well as a team, you can do so much better.",
        person: "Jeremy Hansen",
        role: "Mission specialist",
        picture: samplePictures["artemis-ii-hansen.jpg"],
      },
    ],
    source: "NASA, Houston We Have a Podcast, episodes 283 and 417",
  },
  parts: ["card", "quote", "avatar", "label"],
} satisfies Fixture
