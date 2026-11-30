import { samplePictures } from "./sample-pictures.js"

const samples: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "hero-picture": { picture: samplePictures["hamburg-terminal-at-night.jpg"] },
  "number-with-picture": { picture: samplePictures["straddle-carrier.jpg"] },
  "picture-and-text": { picture: samplePictures["koper-container-ship.jpg"] },
  "picture-grid": {
    tiles: [
      { picture: samplePictures["ship-to-shore-crane.jpg"], label: "Ship-to-shore crane" },
      { picture: samplePictures["straddle-carrier.jpg"], label: "Straddle carrier" },
      { picture: samplePictures["reach-stacker.jpg"], label: "Reach stacker" },
      { picture: samplePictures["yard-tractor.jpg"], label: "Yard tractor" },
    ],
  },
  "picture-with-caption": { picture: samplePictures["rotterdam-ship-at-night.jpg"] },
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
