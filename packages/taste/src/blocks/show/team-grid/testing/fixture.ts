import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const teamGrid = {
  sample: {
    people: [
      {
        name: "Reid Wiseman",
        role: "Commander",
        detail: "Former chief of NASA’s Astronaut Office",
        picture: samplePictures["artemis-ii-wiseman.jpg"],
      },
      {
        name: "Victor Glover",
        role: "Pilot",
        detail: "Pilot of SpaceX Crew-1, 168 days in space",
        picture: samplePictures["artemis-ii-glover.jpg"],
      },
      {
        name: "Christina Koch",
        role: "Mission specialist",
        detail: "Longest single flight by a woman, 328 days",
        picture: samplePictures["artemis-ii-koch.jpg"],
      },
      {
        name: "Jeremy Hansen",
        role: "Mission specialist",
        detail: "First Canadian to lead a NASA astronaut class",
        picture: samplePictures["artemis-ii-hansen.jpg"],
      },
    ],
  },
  parts: ["tile", "avatar", "label", "caption"],
} satisfies Fixture
