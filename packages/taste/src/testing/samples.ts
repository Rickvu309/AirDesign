import { samplePictures } from "./sample-pictures.js"

const samples: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "hero-picture": { picture: samplePictures["hamburg-terminal-at-night.jpg"] },
  "number-with-picture": { picture: samplePictures["straddle-carrier.jpg"] },
  "picture-and-text": { picture: samplePictures["koper-container-ship.jpg"] },
  "team-grid": {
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
  "picture-grid": {
    tiles: [
      { picture: samplePictures["ship-to-shore-crane.jpg"], label: "Ship-to-shore crane" },
      { picture: samplePictures["straddle-carrier.jpg"], label: "Straddle carrier" },
      { picture: samplePictures["reach-stacker.jpg"], label: "Reach stacker" },
      { picture: samplePictures["yard-tractor.jpg"], label: "Yard tractor" },
    ],
  },
  "picture-with-caption": { picture: samplePictures["rotterdam-ship-at-night.jpg"] },
  profile: { picture: samplePictures["artemis-ii-koch.jpg"] },
  screenshot: {
    picture: samplePictures["airdesign-agent-at-work.png"],
    callouts: [{ text: "Agent's slide named", x: 0.511, y: 0.065 }],
    caption: "While you review slide 2, the editor shows that an agent is changing slide 3.",
  },
}

export const sampleOf = (block: string): Readonly<Record<string, unknown>> => samples[block] ?? {}

export type Companion = {
  readonly block: string
  readonly h: number
  readonly props: Readonly<Record<string, unknown>>
}

const companions: Readonly<Record<string, Companion>> = {
  "callout-box": { block: "column", h: 440, props: {} },
}

export const companionOf = (block: string): Companion | undefined => companions[block]
