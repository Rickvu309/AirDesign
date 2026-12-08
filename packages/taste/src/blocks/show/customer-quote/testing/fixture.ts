import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const customerQuote = {
  sample: {
    title: "Astronauts treat Orion as their home on deep space missions",
    words: "Basically Orion is kind of like our RV, you could say, on these deep space missions.",
    person: "Christina Koch",
    role: "Artemis II mission specialist",
    company: "NASA",
    picture: samplePictures["artemis-ii-koch.jpg"],
  },
  parts: ["quote", "avatar", "label", "logo"],
} satisfies Fixture
