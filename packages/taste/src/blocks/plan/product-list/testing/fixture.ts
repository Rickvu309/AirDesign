import type { Fixture } from "../../../../testing/fixture.js"

export const productList = {
  parts: ["header-row", "row", "cell", "label", "picture-mask"],
  deviations: {
    label: "The note appears only when a product is not priced yet or some rooms are left off the slide.",
    "picture-mask": "Pictures appear only when the items carry them; the sample has none to show.",
  },
} satisfies Fixture
