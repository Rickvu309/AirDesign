import { choice, emphasis, emphases, level, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { ratingLevels, ratingGlyph } from "../rating-glyph.js"

export const ratingSizes = ["regular", "small"] as const

export const rating = definePart({
  name: "rating",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Rating"),
    level: level(ratingLevels, ratingLevels),
    size: choice(ratingSizes, "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    sizes: { regular: "{part.rating.size.regular}", small: "{part.rating.size.small}" },
    weight: "{part.rating.weight}",
    ink: "{part.rating.ink}",
    faded: "{part.rating.faded}",
  },
  build: ({ size, ...mark }, settings) => ratingGlyph({ ...mark, side: settings.sizes[size] }, settings),
})
