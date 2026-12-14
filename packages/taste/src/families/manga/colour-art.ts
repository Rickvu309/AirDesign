import type { EyeStyle } from "./head.js"
import type { HairInk } from "./hair.js"
import type { Paint } from "./ink.js"

export const colourArt = {
  line: "#000000",
  skin: { base: "#E4B494", shade: "#8C4E3A" },
  shirt: { base: "#F7F4EE", shade: "#D4C8B8" },
  lip: "#C46A62",
  sclera: "#F7F4EE",
  pupil: "#0A0A0C",
  catch: "#FFFFFF",
  iris: {
    round: "#6B3A22",
    sharp: "#3A6CB8",
    calm: "#2F7A48",
    sleepy: "#C4782A",
    narrow: "#5C5878",
  },
  irisDark: {
    round: "#3A1E12",
    sharp: "#163058",
    calm: "#143820",
    sleepy: "#6A3C10",
    narrow: "#2C2A3C",
  },
  hair: {
    black: { base: "#000000" },
    white: { base: "#F3F0EA", shade: "#C8C2B8" },
    tone: { base: "#8A847C", shade: "#5C5852" },
    shade: { base: "#2A2622", shade: "#100E0C" },
  },
  cloth: {
    paper: { base: "#F7F4EE", shade: "#D4C8B8" },
    tone: { base: "#6A5A4E", shade: "#3A2E28" },
    shade: { base: "#2C3138", shade: "#16191E" },
    inked: { base: "#14161A", shade: "#050608" },
  },
} as const satisfies {
  readonly line: `#${string}`
  readonly skin: { readonly base: `#${string}`; readonly shade: `#${string}` }
  readonly shirt: { readonly base: `#${string}`; readonly shade: `#${string}` }
  readonly lip: `#${string}`
  readonly sclera: `#${string}`
  readonly pupil: `#${string}`
  readonly catch: `#${string}`
  readonly iris: Readonly<Record<EyeStyle, `#${string}`>>
  readonly irisDark: Readonly<Record<EyeStyle, `#${string}`>>
  readonly hair: Readonly<Record<HairInk, { readonly base: `#${string}`; readonly shade?: `#${string}` }>>
  readonly cloth: {
    readonly paper: {
      readonly base: `#${string}`
      readonly shade: `#${string}`
    }
    readonly tone: {
      readonly base: `#${string}`
      readonly shade: `#${string}`
    }
    readonly shade: {
      readonly base: `#${string}`
      readonly shade: `#${string}`
    }
    readonly inked: {
      readonly base: `#${string}`
      readonly shade: `#${string}`
    }
  }
}

export const clothArt = (fill: Paint) => (fill === "ink" ? colourArt.cloth.inked : colourArt.cloth[fill])
