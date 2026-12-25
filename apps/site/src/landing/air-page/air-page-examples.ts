import type { ImageMetadata } from "astro"
import a4 from "./a4.png"
import portrait from "./portrait.png"
import square from "./square.png"
import story from "./story.png"

type PageExample = {
  readonly size: "A4" | "Poster" | "Square" | "Portrait" | "Story"
  readonly picture: ImageMetadata
  readonly alt: string
}

export const pageExamples: readonly PageExample[] = [
  {
    size: "Portrait",
    picture: portrait,
    alt: "A bakery's hiring post. The loaf is a crescent moon over the words Night baker wanted.",
  },
  {
    size: "Square",
    picture: square,
    alt: "A library's reading result. Three piles of books show 12, 22 and 31 minutes a day.",
  },
  {
    size: "Story",
    picture: story,
    alt: "A trail race's last call. Sign-up closes tonight at 23:59, above a mountain ridge.",
  },
  {
    size: "A4",
    picture: a4,
    alt: "A pump's spec sheet, with its performance curve, a picture of the pump and a table of figures.",
  },
]
