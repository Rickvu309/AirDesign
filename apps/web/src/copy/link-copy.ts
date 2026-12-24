import { forEachProduct } from "./product-words.ts"

export const linkCopy = {
  create: "Create link",
  mixed: "Mixed",
  open: "Open link",
  section: "Link",
}

export const linkFileCopy = forEachProduct(({ unit, Unit }) => ({
  slides: `Choose ${unit}`,
  slide: (number: number) => `${Unit} ${String(number)}`,
  target: `Add URL or ${unit} number`,
  invalid: `Use a URL, email or ${unit} number.`,
}))
