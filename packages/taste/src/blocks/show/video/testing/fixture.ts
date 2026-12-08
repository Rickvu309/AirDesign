import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const video = {
  sample: {
    poster: samplePictures["artemis-ii-clip.jpg"],
    video:
      "https://images.nasa.gov/details/Artemis%20II%20Launches%20Astronauts%20to%20the%20Moon%20(Official%20NASA%20Recap)",
  },
  parts: ["caption"],
} satisfies Fixture
